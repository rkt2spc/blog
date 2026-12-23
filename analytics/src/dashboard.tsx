import outfit from '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?inline'
import type { PropsWithChildren } from 'hono/jsx'
import { BLOG_URL } from './blog.ts'
import { getCached } from './cache.ts'
import { Chart } from './chart.tsx'
import css from './dashboard.css?inline'
import { formatNumber } from './format.ts'
import { PERIODS, type Period } from './range.ts'
import { isSkipped } from './skip.ts'
import { DIMENSIONS, getStats, type Dimension, type Filters, type Stats } from './stats.ts'

const PREVIOUS_PERIOD: Partial<Record<Period, string>> = {
  today: 'yesterday at this time',
  '7d': 'the 7 days before',
  '30d': 'the 30 days before',
  '12mo': 'the 12 months before',
}

const ROWS_SHOWN = 8

const regionNames = new Intl.DisplayNames('en', { type: 'region' })

/** The address says what to show, for example `/?period=7d&country=VN`. */
export async function showDashboard(
  request: Request<unknown, IncomingRequestCfProperties>,
  env: Env,
  ctx: ExecutionContext
) {
  const ip = request.headers.get('cf-connecting-ip')
  const { success } = await env.RATE_LIMIT.limit({ key: `dashboard ${ip}` })
  if (!success) {
    return new Response('Too many requests. Please try again in a minute.', { status: 429 })
  }

  const { searchParams: params } = new URL(request.url)
  const period = getPeriod(params)
  const filters = getFilters(params)
  const timeZone = request.cf?.timezone ?? 'UTC'

  const key = new URL(`/?${new URLSearchParams({ ...filters, period, timeZone })}`, request.url)
  const stats = await getCached(key, ctx, () =>
    getStats(env.DB, period, filters, Temporal.Now.zonedDateTimeISO(timeZone))
  )

  const page = (
    <Page>
      <Header live={stats?.live ?? 0} />
      <Controls params={params} period={period} filters={filters} />
      {stats ? <Results params={params} period={period} stats={stats} /> : <Welcome />}
      <Footer timeZone={timeZone} skipped={isSkipped(request)} />
    </Page>
  )

  return new Response(`<!doctype html>${await page.toString()}`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': [
        "default-src 'none'",
        "style-src 'unsafe-inline'",
        'font-src data:',
        `img-src ${BLOG_URL.origin}`,
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join('; '),
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  })
}

function getPeriod(params: URLSearchParams): Period {
  const period = params.get('period') ?? ''
  return Object.hasOwn(PERIODS, period) ? (period as Period) : '30d'
}

function getFilters(params: URLSearchParams): Filters {
  const dimensions = Object.keys(DIMENSIONS) as Dimension[]
  return Object.fromEntries(
    dimensions.filter((key) => params.has(key)).map((key) => [key, params.get(key)])
  )
}

/** The address of the same page with one thing changed, or removed if there is no value */
function getHref(params: URLSearchParams, key: 'period' | Dimension, value?: string) {
  const changed = new URLSearchParams(params)
  changed.delete(key)
  if (value !== undefined) changed.set(key, value)
  return `/?${changed}`
}

function getName(dimension: Dimension, value: string) {
  if (dimension === 'source' && value === '') return 'Direct or unknown'
  if (dimension !== 'country') return value

  // Cloudflare also uses XX for unknown places and T1 for the Tor network
  if (value === 'T1') return 'Tor network'
  return /^(?!XX)[A-Z]{2}$/.test(value) ? regionNames.of(value) : 'Unknown'
}

function Page({ children }: PropsWithChildren) {
  const fontFace = `@font-face { font-family: Outfit; font-weight: 100 900; src: url(${outfit}) }`

  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Analytics | Tuan’s Corner</title>
        <link rel="icon" href={`${BLOG_URL.origin}/favicon-32x32.png`} />
        <style dangerouslySetInnerHTML={{ __html: fontFace + css }} />
      </head>
      <body>{children}</body>
    </html>
  )
}

function Header({ live }: { live: number }) {
  return (
    <header>
      <a href={BLOG_URL.origin}>
        <img src={`${BLOG_URL.origin}/static/images/logo.svg`} alt="" width="32" height="32" />
        Tuan’s Corner
      </a>
      <h1>Analytics</h1>
      <p className={live > 0 ? 'live on' : 'live'}>{formatNumber(live)} online</p>
    </header>
  )
}

type ControlsProps = { params: URLSearchParams; period: Period; filters: Filters }

function Controls({ params, period, filters }: ControlsProps) {
  return (
    <div className="controls">
      <nav aria-label="Period">
        {Object.entries(PERIODS).map(([key, name]) => (
          <a
            href={getHref(params, 'period', key)}
            aria-current={key === period ? 'page' : undefined}
          >
            {name}
          </a>
        ))}
      </nav>
      {(Object.entries(filters) as [Dimension, string][]).map(([dimension, value]) => {
        const name = getName(dimension, value)
        return (
          <a
            className="filter"
            href={getHref(params, dimension)}
            aria-label={`Remove filter: ${name}`}
          >
            {name} ✕
          </a>
        )
      })}
    </div>
  )
}

function Welcome() {
  return (
    <main>
      <section className="welcome">
        <h2>No visits yet</h2>
        <p>They show up here a few seconds after someone opens the blog.</p>
      </section>
    </main>
  )
}

type ResultsProps = { params: URLSearchParams; period: Period; stats: Stats }

function Results({ params, period, stats }: ResultsProps) {
  const { total, previous, buckets, lists } = stats

  return (
    <main>
      <section aria-label="Visits over time">
        <dl>
          <div>
            <dt>
              <i className="key visitors" />
              Visitors
            </dt>
            <dd>{formatNumber(total.visitors)}</dd>
            {previous && <Change now={total.visitors} before={previous.visitors} period={period} />}
          </div>
          <div>
            <dt>
              <i className="key views" />
              Page views
            </dt>
            <dd>{formatNumber(total.views)}</dd>
            {previous && <Change now={total.views} before={previous.views} period={period} />}
          </div>
        </dl>
        <Chart buckets={buckets} />
      </section>
      <div className="lists">
        {(Object.keys(DIMENSIONS) as Dimension[]).map((dimension) => (
          <List params={params} dimension={dimension} rows={lists[dimension]} />
        ))}
      </div>
    </main>
  )
}

function Change({ now, before, period }: { now: number; before: number; period: Period }) {
  if (before === 0) return null

  const percent = Math.round((now / before - 1) * 100)
  const amount = `${formatNumber(Math.abs(percent))}% ${percent < 0 ? 'fewer' : 'more'} than`

  return (
    <dd className="change">
      {percent === 0 ? 'Same as' : amount} {PREVIOUS_PERIOD[period]}
    </dd>
  )
}

type ListProps = { params: URLSearchParams; dimension: Dimension; rows: Stats['lists'][Dimension] }

function List({ params, dimension, rows }: ListProps) {
  const toTableRow = ({ name: value, visitors, views }: ListProps['rows'][number]) => {
    const name = getName(dimension, value)
    return (
      <tr>
        <td style={{ '--share': `${(visitors / rows[0].visitors) * 100}%` }}>
          <a href={getHref(params, dimension, value)} title={name}>
            {name}
          </a>
        </td>
        <td>{formatNumber(visitors)}</td>
        <td>{formatNumber(views)}</td>
      </tr>
    )
  }

  return (
    <section>
      <table>
        <thead>
          <tr>
            <th>
              <h2>{DIMENSIONS[dimension]}</h2>
            </th>
            <th>Visitors</th>
            <th>Views</th>
          </tr>
        </thead>
        <tbody>{rows.slice(0, ROWS_SHOWN).map(toTableRow)}</tbody>
      </table>
      {rows.length === 0 && <p className="empty">Nothing in this period</p>}
      {rows.length > ROWS_SHOWN && (
        <details>
          <summary>{rows.length - ROWS_SHOWN} more</summary>
          <table>
            <tbody>{rows.slice(ROWS_SHOWN).map(toTableRow)}</tbody>
          </table>
        </details>
      )}
    </section>
  )
}

function Footer({ timeZone, skipped }: { timeZone: string; skipped: boolean }) {
  return (
    <footer>
      <p>
        Visits are counted without cookies and without storing IP addresses. That’s why someone who
        comes back on another day counts as a new visitor. Days follow the{' '}
        {timeZone.replaceAll('_', ' ')} time zone.
      </p>
      <form method="post">
        {skipped && 'Visits from this browser aren’t counted. '}
        <button>{skipped ? 'Count them again' : 'Don’t count my visits'}</button>
      </form>
    </footer>
  )
}
