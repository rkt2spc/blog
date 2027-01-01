import outfit from '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?inline'
import type { PropsWithChildren } from 'hono/jsx'
import { BLOG_URL } from './blog.ts'
import { getCached } from './cache.ts'
import { Chart } from './chart.tsx'
import css from './dashboard.css?inline'
import { DIMENSIONS, type Dimension } from './dimensions.ts'
import { formatNumber } from './format.ts'
import { PERIODS, type Period } from './range.ts'
import { getSkipCookie, isSkipped } from './skip.ts'
import { getStats, type Filters, type Stats } from './stats.ts'

const ROWS_SHOWN = 8

const regionNames = new Intl.DisplayNames('en', { type: 'region' })

/** The address says what to show, for example `/?period=today&country=VN`. */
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
  const skipped = isSkipped(request)

  const key = new URL(`/?${new URLSearchParams({ ...filters, period, timeZone })}`, request.url)
  let stats: Stats | undefined
  try {
    stats = await getCached(key, ctx, () =>
      getStats(env, period, filters, Temporal.Now.zonedDateTimeISO(timeZone))
    )
  } catch (error) {
    console.error({ message: 'Could not read the numbers', error: String(error) })
  }

  const page = (
    <Page>
      <Header />
      <Controls params={params} period={period} filters={filters} />
      {stats ? <Results params={params} stats={stats} /> : <Unavailable />}
      <Footer timeZone={timeZone} skipped={skipped} />
    </Page>
  )

  return new Response(`<!doctype html>${await page.toString()}`, {
    status: stats ? 200 : 503,
    headers: {
      // Starts the 400 days again, and replaces cookies from before 2027, which the blog can't read
      ...(skipped && { 'Set-Cookie': getSkipCookie() }),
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
  return Object.hasOwn(PERIODS, period) ? (period as Period) : '7d'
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

function Header() {
  return (
    <header>
      <a href={BLOG_URL.origin}>
        <img src={`${BLOG_URL.origin}/static/images/logo.svg`} alt="" width="32" height="32" />
        Tuan’s Corner
      </a>
      <h1>Analytics</h1>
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

function Unavailable() {
  return (
    <main>
      <section className="unavailable">
        <h2>The numbers aren’t available right now</h2>
        <p>Please try again in a minute.</p>
      </section>
    </main>
  )
}

function Results({ params, stats }: { params: URLSearchParams; stats: Stats }) {
  const { total, previous, buckets, lists } = stats

  return (
    <main>
      <section aria-label="Visits over time">
        <dl>
          <div>
            <dt>
              <i className="key visits" />
              Visits
            </dt>
            <dd>{formatNumber(total.visits)}</dd>
            {previous && <Change today={total.visits} yesterday={previous.visits} />}
          </div>
          <div>
            <dt>
              <i className="key views" />
              Page views
            </dt>
            <dd>{formatNumber(total.views)}</dd>
            {previous && <Change today={total.views} yesterday={previous.views} />}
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

function Change({ today, yesterday }: { today: number; yesterday: number }) {
  if (yesterday === 0) return null

  const percent = Math.round((today / yesterday - 1) * 100)
  const amount = `${formatNumber(Math.abs(percent))}% ${percent < 0 ? 'fewer' : 'more'} than`

  return <dd className="change">{percent === 0 ? 'Same as' : amount} yesterday at this time</dd>
}

type ListProps = { params: URLSearchParams; dimension: Dimension; rows: Stats['lists'][Dimension] }

function List({ params, dimension, rows }: ListProps) {
  // Only the first page of a visit comes from another site, so both numbers are the same there
  const hasViews = dimension !== 'source'

  const toTableRow = ({ name: value, visits, views }: ListProps['rows'][number]) => {
    const name = getName(dimension, value)
    return (
      <tr>
        <td style={{ '--share': `${(views / rows[0].views) * 100}%` }}>
          <a href={getHref(params, dimension, value)} title={name}>
            {name}
          </a>
        </td>
        <td>{formatNumber(visits)}</td>
        {hasViews && <td>{formatNumber(views)}</td>}
      </tr>
    )
  }

  return (
    <section>
      <table>
        <thead>
          <tr>
            <th>
              <h2>{DIMENSIONS[dimension].title}</h2>
            </th>
            <th>Visits</th>
            {hasViews && <th>Views</th>}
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
        Counted by Cloudflare Web Analytics, without cookies. A visit starts when someone opens the
        blog directly or from another site. Some ad blockers prevent this, so not everyone is
        counted. Days follow the {timeZone.replaceAll('_', ' ')} time zone.
      </p>
      <form method="post">
        {skipped && 'Visits from this browser aren’t counted. '}
        <button>{skipped ? 'Count them again' : 'Don’t count my visits'}</button>
      </form>
    </footer>
  )
}
