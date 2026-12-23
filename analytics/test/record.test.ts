import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { expect, it } from 'vitest'
import worker from '../src/index.ts'

const PHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1'
const COMPUTER =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0'

async function send(body: unknown, headers: Record<string, string> = {}) {
  const json = JSON.stringify(body)
  const request = new Request<unknown, IncomingRequestCfProperties>(
    'https://rkt2spc.com/api/view',
    {
      method: 'POST',
      body: json,
      headers: {
        'content-length': String(json.length),
        'cf-connecting-ip': '192.0.2.1',
        origin: 'https://rkt2spc.com',
        'user-agent': PHONE,
        ...headers,
      },
      cf: { country: 'VN' } as IncomingRequestCfProperties,
    }
  )
  const ctx = createExecutionContext()
  const { status } = await worker.fetch(request, env, ctx)
  await waitOnExecutionContext(ctx)
  return status
}

async function getViews() {
  const { results } = await env.DB.prepare('SELECT * FROM views ORDER BY rowid').all()
  return results
}

it('saves a page view without the IP address or the browser’s full description', async () => {
  expect(await send({ path: '/blog/hello', source: 'www.google.com.vn' })).toBe(204)

  expect(await getViews()).toEqual([
    {
      time: expect.closeTo(Date.now() / 1000, -1),
      path: '/blog/hello',
      source: 'Google',
      country: 'VN',
      browser: 'Safari',
      os: 'iOS',
      device: 'Phone',
      visitor: expect.stringMatching(/^[0-9a-f]{16}$/),
    },
  ])
})

it('recognizes the same visitor on the same day only', async () => {
  await send({ path: '/', source: '' })
  await send({ path: '/about', source: '' })
  await send({ path: '/', source: '' }, { 'user-agent': COMPUTER })
  await send({ path: '/', source: '' }, { 'cf-connecting-ip': '192.0.2.2' })

  // The next day: the old random value is gone, so the same visitor gets a new hash
  await env.DB.prepare("UPDATE salts SET day = '2000-01-01'").run()
  await send({ path: '/', source: '' })

  const [first, second, ...others] = (await getViews()).map(({ visitor }) => visitor)
  expect(second).toBe(first)
  expect(new Set([first, ...others]).size).toBe(4)

  const { results: salts } = await env.DB.prepare('SELECT day FROM salts').all()
  expect(salts).toEqual([{ day: new Date().toISOString().slice(0, 10) }])
})

it.each([
  ['', ''],
  ['rkt2spc.com', null],
  ['news.ycombinator.com', 'Hacker News'],
  ['t.co', 'X'],
  ['l.facebook.com', 'Facebook'],
  ['Newsletter', 'newsletter'],
  ['notgoogle.com', 'notgoogle.com'],
  ['Any text at all', ''],
])('turns the source %j into %j', async (source, expected) => {
  await send({ path: '/', source })
  expect(await getViews()).toMatchObject([{ source: expected }])
})

it.each([
  ['bots', '/', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }],
  ['requests without a browser', '/', { 'user-agent': '' }],
  ['people who asked not to be counted', '/', { cookie: 'theme=dark; skip_analytics=1' }],
  ['pages that don’t exist', '/not-a-page', {}],
  ['other addresses that lead to a page', '/about/', {}],
  ['files that aren’t pages', '/avatar.png', {}],
])('doesn’t count %s', async (_, path, headers) => {
  expect(await send({ path, source: '' }, headers)).toBe(204)
  expect(await getViews()).toEqual([])
})

it('stops counting an address that sends too much', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.3' }
  await Promise.all(Array.from({ length: 70 }, () => send({ path: '/', source: '' }, headers)))
  expect(await getViews()).toHaveLength(60)
})

it.each([
  ['another site', 403, { path: '/', source: '' }, { origin: 'https://example.com' }],
  ['a missing path', 400, { source: '' }, {}],
  ['something other than a path', 400, { path: 'https://rkt2spc.com/', source: '' }, {}],
  ['a path with a host', 400, { path: '//example.com/', source: '' }, {}],
  ['a path with a query', 400, { path: '/?q=1', source: '' }, {}],
  ['a missing source', 400, { path: '/' }, {}],
  ['no data', 400, null, {}],
  ['too much data', 400, { path: '/', source: 'x'.repeat(3000) }, {}],
])('refuses %s', async (_, status, body, headers) => {
  expect(await send(body, headers)).toBe(status)
  expect(await getViews()).toEqual([])
})
