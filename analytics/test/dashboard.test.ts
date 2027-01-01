import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeEach, expect, it, vi } from 'vitest'
import { DIMENSIONS, type Dimension } from '../src/dimensions.ts'
import worker from '../src/index.ts'

/** What Cloudflare answers for each list, as `[name, visits, views]`. `time` is for the chart. */
type Answers = Partial<Record<Dimension | 'time', [string | number, number, number][]>>

const SITEMAP = ['/', '/blog', '/blog/one', '/blog/two']
  .map((path) => `<url><loc>https://rkt2spc.com${path}</loc></url>`)
  .join('')

const BLOG = { fetch: async () => new Response(SITEMAP) } as unknown as Fetcher

let origin: string

beforeEach(() => {
  // The numbers are cached by address
  origin = `https://${crypto.randomUUID()}.example.com`

  vi.spyOn(Temporal.Now, 'zonedDateTimeISO').mockImplementation((timeZone = 'UTC') =>
    Temporal.Instant.from('2026-12-23T12:20Z').toZonedDateTimeISO(timeZone)
  )
})

/** The start of a quarter of an hour, as Cloudflare returns it */
function at(time: string) {
  return Temporal.Instant.from(time).epochMilliseconds / 1000
}

/** Stands in for Cloudflare's numbers. */
function answer(answers: Answers) {
  return vi.fn<AnalyticsSQLBinding['query']>(async ({ query }) => {
    const dimensions = Object.keys(DIMENSIONS) as Dimension[]
    const list = dimensions.find((key) => query.includes(`SELECT ${DIMENSIONS[key].sql} AS name`))
    const rows = answers[list ?? 'time'] ?? []
    const data = rows.map(([name, visits, views]) => ({ name, visits, views }))
    return { data, rows: data.length } as unknown as AnalyticsSQLResult<never>
  })
}

async function open(
  search = '',
  query: ReturnType<typeof answer> = answer({}),
  init?: RequestInit<IncomingRequestCfProperties>
) {
  const request = new Request<unknown, IncomingRequestCfProperties>(`${origin}/${search}`, init)
  const ctx = createExecutionContext()
  const ANALYTICS = { query } as AnalyticsSQLBinding
  const response = await worker.fetch(request, { ...env, ANALYTICS, BLOG }, ctx)
  const html = await response.text()
  await waitOnExecutionContext(ctx)

  const text = html
    .replace(/<style>.*?<\/style>/s, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

  return { response, html, text }
}

it('shows visits and page views, and lists where they came from', async () => {
  const query = answer({
    time: [
      [at('2026-12-23T08:15Z'), 1, 3],
      [at('2026-12-20T23:45Z'), 2, 2],
    ],
    path: [
      ['/blog/two', 1, 1],
      ['/blog/one', 1, 3],
      ['/', 1, 1],
    ],
    source: [
      ['rkt2spc.com', 0, 2],
      ['Google', 2, 2],
      ['', 1, 1],
    ],
    country: [
      ['VN', 2, 4],
      ['SG', 1, 1],
    ],
  })

  const { response, text, html } = await open('', query)
  expect(response.status).toBe(200)
  expect(html.match(/aria-current="page">[^<]*/g)).toEqual(['aria-current="page">7 days'])
  expect(text).toContain('Visits 3 Page views 5')
  expect(text).toContain('Pages Visits Views /blog/one 1 3 / 1 1 /blog/two 1 1')
  expect(text).toContain('Sources Visits Google 2 Direct or unknown 1 Countries')
  expect(text).toContain('Countries Visits Views Vietnam 2 4 Singapore 1 1')
  expect(text).toContain('Browsers Visits Views Nothing in this period')
})

it('only lists pages that exist', async () => {
  const query = answer({
    path: [
      ['/blog/page/2', 1, 1],
      ['/made-up', 1, 1],
      ['/made-up/page/2', 1, 1],
    ],
  })

  const { text } = await open('', query)
  expect(text).toContain('Pages Visits Views /blog/page/2 1 1 Sources')
})

it('limits everything to the chosen filters', async () => {
  const query = answer({})
  const { html } = await open('?path=/blog/one&source=', query)

  expect(query).toHaveBeenCalledTimes(7)
  for (const [request] of query.mock.calls) {
    expect(request.query).toContain('AND (requestPath) = $path')
    expect(request.query).toContain(`AND (${DIMENSIONS.source.sql}) = $source`)
    expect(request.params).toMatchObject({ host: 'rkt2spc.com', path: '/blog/one', source: '' })
  }

  // Each filter can be removed without losing the other
  expect(html).toContain('<a class="filter" href="/?path=%2Fblog%2Fone"')
  expect(html).toContain('<a class="filter" href="/?source="')
})

it('draws a column for each day in the viewer’s time zone', async () => {
  const query = answer({
    time: [
      [at('2026-12-21T16:45Z'), 1, 1], // 23:45 in Vietnam
      [at('2026-12-21T17:00Z'), 2, 3], // midnight
      [at('2026-12-23T12:15Z'), 1, 2],
    ],
  })

  const cf = { timezone: 'Asia/Ho_Chi_Minh' } as IncomingRequestCfProperties
  const { html, text } = await open('', query, { cf })
  expect(query.mock.calls[0][0].params).toMatchObject({
    start: '2026-12-16T17:00:00.000Z',
    end: '2026-12-23T17:00:00.000Z',
  })
  expect(text).toContain('Asia/Ho Chi Minh')

  const columns = [...html.matchAll(/aria-label="([^"]*: [^"]*page views?)"/g)]
  expect(columns.map(([, label]) => label)).toEqual([
    'Thu, Dec 17, 2026: 0 visits, 0 page views',
    'Fri, Dec 18, 2026: 0 visits, 0 page views',
    'Sat, Dec 19, 2026: 0 visits, 0 page views',
    'Sun, Dec 20, 2026: 0 visits, 0 page views',
    'Mon, Dec 21, 2026: 1 visit, 1 page view',
    'Tue, Dec 22, 2026: 2 visits, 3 page views',
    'Wed, Dec 23, 2026: 1 visit, 2 page views',
  ])
})

it('compares today with yesterday at the same time', async () => {
  const query = answer({
    time: [
      [at('2026-12-22T12:00Z'), 1, 4],
      [at('2026-12-22T12:30Z'), 5, 5],
      [at('2026-12-23T00:00Z'), 2, 3],
    ],
  })

  const { text } = await open('?period=today', query)
  expect(text).toContain('Visits 2 100% more than yesterday at this time')
  expect(text).toContain('Page views 3 25% fewer than yesterday at this time')
})

it('reuses the numbers for a while, separately for each address and time zone', async () => {
  const query = answer({})
  await open('', query)
  await open('', query)
  expect(query).toHaveBeenCalledTimes(7)

  await open('?period=today', query)
  expect(query).toHaveBeenCalledTimes(14)

  await open('', query, { cf: { timezone: 'Asia/Singapore' } as IncomingRequestCfProperties })
  expect(query).toHaveBeenCalledTimes(21)
})

it('says so when the numbers can’t be loaded, and tries again the next time', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const failing = answer({}).mockRejectedValue(new Error('Out of order'))

  const { response, text } = await open('', failing)
  expect(response.status).toBe(503)
  expect(text).toContain('The numbers aren’t available right now')
  expect(log).toHaveBeenCalledOnce()

  expect((await open()).response.status).toBe(200)
})

it('turns away an address that opens it too often', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.4' }
  const responses = await Promise.all(
    Array.from({ length: 70 }, () => open('', answer({}), { headers }))
  )
  expect(responses.filter(({ response }) => response.status === 429)).toHaveLength(10)
})

it('stops counting a browser on request, and starts again', async () => {
  expect((await open()).text).toContain('Don’t count my visits')

  const off = (await open('?period=7d', undefined, { method: 'POST' })).response
  expect(off.status).toBe(303)
  expect(off.headers.get('location')).toBe(`${origin}/?period=7d`)
  const cookie =
    'skip_analytics=1; Domain=rkt2spc.com; Path=/; Max-Age=34560000; Secure; SameSite=Lax'
  expect(off.headers.get('set-cookie')).toBe(cookie)

  const headers = { cookie: 'skip_analytics=1' }
  const skipped = await open('', undefined, { headers })
  expect(skipped.text).toContain('Visits from this browser aren’t counted.')
  expect(skipped.response.headers.get('set-cookie')).toBe(cookie)

  const on = (await open('', undefined, { method: 'POST', headers })).response
  expect(on.headers.get('set-cookie')).toContain('Max-Age=0;')
  expect((await open()).response.headers.has('set-cookie')).toBe(false)
})

it('copes with odd values', async () => {
  const query = answer({
    source: [['<script>alert(1)</script>', 1, 1]],
    browser: [['"onclick="', 1, 1]],
    country: [
      ['T1', 1, 1],
      ['XX', 1, 1],
      ['', 1, 1],
    ],
  })

  const { response, html, text } = await open('?browser="onclick="', query)
  expect(response.status).toBe(200)
  expect(html).not.toContain('<script')
  expect(html).not.toContain('"onclick="')
  expect(text).toContain('Tor network')
  expect(text).toContain('Unknown')
})
