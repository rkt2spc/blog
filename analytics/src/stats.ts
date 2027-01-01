import { BLOG_URL, getPages } from './blog.ts'
import { DIMENSIONS, type Dimension } from './dimensions.ts'
import { getRange, type Bucket, type Period, type Span } from './range.ts'

/** Limits every number on the dashboard to, for example, one page or one country */
export type Filters = Partial<Record<Dimension, string>>

/** A visit is a page view that doesn't come from another page of the blog. */
export type Counts = { visits: number; views: number }

type Row<Name> = Counts & { name: Name }

export type Stats = {
  total: Counts
  /** Only for today */
  previous?: Counts
  buckets: (Bucket & Counts)[]
  lists: Record<Dimension, Row<string>[]>
}

/** Short enough to add up to whole hours and days in every time zone */
const QUARTER_HOUR = "toUnixTimestamp(toStartOfInterval(timestamp, INTERVAL '15' MINUTE))"

/** Gets the numbers from Cloudflare Web Analytics. */
export async function getStats(
  env: Env,
  period: Period,
  filters: Filters,
  now: Temporal.ZonedDateTime
): Promise<Stats> {
  const range = getRange(period, now)
  const { start, end, previous, buckets } = range
  const list = (dimension: Dimension) =>
    count<string>(env, DIMENSIONS[dimension].sql, range, filters)

  const [pages, times, path, source, country, browser, os, device] = await Promise.all([
    getPages(env),
    count<number>(env, QUARTER_HOUR, { start: previous?.start ?? start, end }, filters),
    list('path'),
    list('source'),
    list('country'),
    list('browser'),
    list('os'),
    list('device'),
  ])

  const sum = (span: Span) => {
    const rows = times.filter(({ name }) => name >= span.start && name < span.end)
    return {
      visits: rows.reduce((total, { visits }) => total + visits, 0),
      views: rows.reduce((total, { views }) => total + views, 0),
    }
  }

  return {
    total: sum(range),
    previous: previous && sum(previous),
    buckets: buckets.map((bucket) => ({ ...bucket, ...sum(bucket) })),
    lists: {
      // Anyone can send made-up addresses to Cloudflare, and the dashboard is public
      path: path.filter(({ name }) => pages.has(name)),
      // Without the blog itself
      source: source.filter(({ visits }) => visits > 0),
      country,
      browser,
      os,
      device,
    },
  }
}

/** Counts visits and page views for each value of `name`, which is a piece of SQL. */
async function count<Name extends string | number>(
  env: Env,
  name: string,
  { start, end }: Span,
  filters: Filters
) {
  const conditions = (Object.keys(filters) as Dimension[]).map(
    (dimension) => `AND (${DIMENSIONS[dimension].sql}) = $${dimension}`
  )

  const { data } = await env.ANALYTICS.query<Row<Name>>({
    // Cloudflare counts a click on a link within a page as another page view. `NOT` leaves it out.
    query: `
      SELECT ${name} AS name, COUNT(*) AS views, countIf(refererHost != requestHost) AS visits
      FROM events.rumPageloadEvents
      WHERE timestamp >= $start AND timestamp < $end
        AND requestHost = $host
        AND bot = 0
        AND NOT (refererHost = requestHost AND refererPath = requestPath)
        ${conditions.join(' ')}
      GROUP BY name
      ORDER BY views DESC
      LIMIT 1000`,
    params: {
      ...filters,
      start: new Date(start * 1000).toISOString(),
      end: new Date(end * 1000).toISOString(),
      host: BLOG_URL.host,
    },
  })

  // Rows with the same numbers come in any order
  return data.sort((a, b) => b.views - a.views || b.visits - a.visits || (a.name < b.name ? -1 : 1))
}
