import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeEach, expect, it } from 'vitest'
import worker from '../src/index.ts'

const MINUTE = 60
const DAY = 24 * 60 * MINUTE

let origin: string

beforeEach(() => {
  // The numbers are cached by address
  origin = `https://${crypto.randomUUID()}.example.com`
})

async function open(search = '', init?: RequestInit<IncomingRequestCfProperties>) {
  const request = new Request<unknown, IncomingRequestCfProperties>(`${origin}/${search}`, init)
  const ctx = createExecutionContext()
  const response = await worker.fetch(request, env, ctx)
  const html = await response.text()
  await waitOnExecutionContext(ctx)

  const text = html
    .replace(/<style>.*?<\/style>/s, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

  return { response, html, text }
}

async function addView(visitor: string, view: Record<string, string | number | null> = {}) {
  const row = {
    time: Math.floor(Date.now() / 1000),
    path: '/',
    source: '',
    country: 'VN',
    browser: 'Safari',
    os: 'iOS',
    device: 'Phone',
    visitor,
    ...view,
  }
  const columns = Object.keys(row)

  await env.DB.prepare(`INSERT INTO views (${columns}) VALUES (${columns.map(() => '?')})`)
    .bind(...Object.values(row))
    .run()
}

const ago = (seconds: number) => ({ time: Math.floor(Date.now() / 1000) - seconds })

it('explains the empty page before the first visit', async () => {
  const { response, text } = await open()
  expect(response.status).toBe(200)
  expect(text).toContain('No visits yet')

  // The first visit shows up right away
  await addView('a')
  expect((await open()).text).toContain('Visitors 1 Page views 1')
})

it('counts visitors and page views, and lists where they came from', async () => {
  await addView('a', { path: '/blog/one', source: 'Google' })
  await addView('a', { path: '/blog/two', source: null })
  await addView('b', { path: '/blog/one', source: '', country: 'SG', ...ago(10 * MINUTE) })
  await addView('c', { path: '/blog/one', ...ago(40 * DAY) })

  const { text, html } = await open('?period=30d')
  expect(html.match(/aria-current="page">[^<]*/g)).toEqual(['aria-current="page">30 days'])
  expect(text).toContain('1 online')
  expect(text).toContain('Visitors 2 Page views 3')
  expect(text).toContain('Pages Visitors Views /blog/one 2 2 /blog/two 1 1')
  expect(text).toContain('Sources Visitors Views Direct or unknown 1 1 Google 1 1 Countries')
  expect(text).toContain('Countries Visitors Views Vietnam 1 2 Singapore 1 1')

  expect((await open('?period=all')).text).toContain('Visitors 3 Page views 4')
})

it('limits everything to the chosen filters', async () => {
  await addView('a', { path: '/blog/one', source: 'Google' })
  await addView('b', { path: '/blog/one', source: '' })
  await addView('b', { path: '/blog/two', source: '' })

  const { text, html } = await open('?path=/blog/one&source=')
  expect(text).toContain('Visitors 1 Page views 1')
  expect(text).not.toContain('Google')

  // Each filter can be removed without losing the other
  expect(html).toContain('<a class="filter" href="/?path=%2Fblog%2Fone"')
  expect(html).toContain('<a class="filter" href="/?source="')
})

it('draws a column for each day, limited to the chosen filters', async () => {
  await addView('a', { path: '/blog/one' })
  await addView('a', { path: '/blog/one' })
  await addView('b', { path: '/blog/two' })
  await addView('c', { path: '/blog/one', ...ago(DAY) })

  const getColumns = async (search: string) => {
    const { html } = await open(search)
    return [...html.matchAll(/aria-label="[^"]*: (\d+ visitors?, \d+ page views?)"/g)].map(
      ([, counts]) => counts
    )
  }

  const columns = await getColumns('?period=30d')
  expect(columns).toHaveLength(30)
  expect(columns.slice(-3)).toEqual([
    '0 visitors, 0 page views',
    '1 visitor, 1 page view',
    '2 visitors, 3 page views',
  ])

  const filtered = await getColumns('?period=30d&path=/blog/one')
  expect(filtered.slice(-2)).toEqual(['1 visitor, 1 page view', '1 visitor, 2 page views'])
})

it('compares with the previous period only once it was counted in full', async () => {
  await addView('a')
  await addView('b')
  await addView('c', ago(10 * DAY))
  expect((await open('?period=7d')).text).not.toContain('the 7 days before')

  await addView('d', ago(20 * DAY))
  origin = 'https://another.example.com'
  expect((await open('?period=7d')).text).toContain('Visitors 2 100% more than the 7 days before')
})

it('reuses the numbers for a while, separately for each address and time zone', async () => {
  await addView('a')
  expect((await open()).text).toContain('Visitors 1')

  await addView('b')
  expect((await open()).text).toContain('Visitors 1')
  expect((await open('?period=7d')).text).toContain('Visitors 2')

  const cf = { timezone: 'Asia/Singapore' } as IncomingRequestCfProperties
  const { text } = await open('', { cf })
  expect(text).toContain('Visitors 2')
  expect(text).toContain('Asia/Singapore')
})

it('turns away an address that opens it too often', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.4' }
  const responses = await Promise.all(Array.from({ length: 70 }, () => open('', { headers })))
  expect(responses.filter(({ response }) => response.status === 429)).toHaveLength(10)
})

it('stops counting a browser on request, and starts again', async () => {
  expect((await open()).text).toContain('Don’t count my visits')

  const off = (await open('?period=7d', { method: 'POST' })).response
  expect(off.status).toBe(303)
  expect(off.headers.get('location')).toBe(`${origin}/?period=7d`)
  expect(off.headers.get('set-cookie')).toMatch(
    /^skip_analytics=1; Domain=rkt2spc\.com; Path=\/; Max-Age=34560000;/
  )

  const headers = { cookie: 'skip_analytics=1' }
  expect((await open('', { headers })).text).toContain('Visits from this browser aren’t counted.')

  const on = (await open('', { method: 'POST', headers })).response
  expect(on.headers.get('set-cookie')).toContain('Max-Age=0;')
})

it('copes with odd values', async () => {
  await addView('a', { path: '/<script>alert(1)</script>', country: 'T1' })
  await addView('b', { path: '/"onclick="', country: 'XX' })
  await addView('c', { country: '' })

  const { response, html, text } = await open()
  expect(response.status).toBe(200)
  expect(html).not.toContain('<script')
  expect(html).not.toContain('"onclick="')
  expect(text).toContain('Tor network')
  expect(text).toContain('Unknown')
})
