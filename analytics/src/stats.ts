import type { Bucket, Period } from './range.ts'
import { getRange } from './range.ts'

/** The lists on the dashboard. The names on the left are columns of the `views` table. */
export const DIMENSIONS = {
  path: 'Pages',
  source: 'Sources',
  country: 'Countries',
  browser: 'Browsers',
  os: 'Systems',
  device: 'Devices',
}

export type Dimension = keyof typeof DIMENSIONS

/** Limits every number on the dashboard to, for example, one page or one country */
export type Filters = Partial<Record<Dimension, string>>

export type Counts = { visitors: number; views: number }

export type Stats = {
  total: Counts
  /** Missing if the blog wasn't being counted yet for all of the previous period */
  previous?: Counts
  buckets: (Bucket & Counts)[]
  lists: Record<Dimension, ({ name: string } & Counts)[]>
  /** Visitors in the last five minutes */
  live: number
}

const COUNTS = 'COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views'

/** Returns nothing if there are no page views at all yet. */
export async function getStats(
  db: D1Database,
  period: Period,
  filters: Filters,
  now: Temporal.ZonedDateTime
): Promise<Stats | undefined> {
  const firstView = await db.prepare('SELECT MIN(time) AS time FROM views').first<number>('time')
  if (!firstView) return

  const range = getRange(period, now, Temporal.Instant.fromEpochMilliseconds(firstView * 1000))
  const { previous } = range

  const dimensions = Object.keys(DIMENSIONS) as Dimension[]
  const filtered = dimensions.filter((dimension) => filters[dimension] !== undefined)
  const conditions = filtered.map((dimension) => ` AND views.${dimension} = ?`).join('')
  const values = filtered.map((dimension) => filters[dimension])

  const count = ({ start, end }: { start: number; end: number }) =>
    db
      .prepare(`SELECT ${COUNTS} FROM views WHERE time >= ? AND time < ?${conditions}`)
      .bind(start, end, ...values)

  const [total, previousTotal, live, buckets, ...lists] = await db.batch<Counts & { name: string }>(
    [
      count(range),
      count(previous ?? range),
      db
        .prepare('SELECT COUNT(DISTINCT visitor) AS visitors FROM views WHERE time >= ?')
        .bind(now.epochMilliseconds / 1000 - 5 * 60),
      db
        .prepare(
          `SELECT COUNT(DISTINCT visitor) AS visitors, COUNT(visitor) AS views
         FROM json_each(?) AS bucket
         LEFT JOIN views ON time >= bucket.value ->> 'start' AND time < bucket.value ->> 'end'${conditions}
         GROUP BY bucket.key
         ORDER BY bucket.key`
        )
        .bind(JSON.stringify(range.buckets), ...values),
      ...dimensions.map((dimension) =>
        db
          .prepare(
            `SELECT ${dimension} AS name, ${COUNTS}
           FROM views
           WHERE time >= ? AND time < ? AND ${dimension} IS NOT NULL${conditions}
           GROUP BY name
           ORDER BY visitors DESC, views DESC, name
           LIMIT 200`
          )
          .bind(range.start, range.end, ...values)
      ),
    ]
  )

  return {
    total: total.results[0],
    previous: previous && firstView <= previous.start ? previousTotal.results[0] : undefined,
    live: live.results[0].visitors,
    buckets: range.buckets.map((bucket, index) => ({ ...bucket, ...buckets.results[index] })),
    lists: Object.fromEntries(
      dimensions.map((dimension, index) => [dimension, lists[index].results])
    ) as Stats['lists'],
  }
}
