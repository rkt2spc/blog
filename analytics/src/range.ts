export const PERIODS = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
  '12mo': '12 months',
  all: 'All time',
}

export type Period = keyof typeof PERIODS

/** Unix seconds. The end isn't included. */
type Span = { start: number; end: number }

/** One column of the chart */
export type Bucket = Span & { label: string; title: string }

export type Range = Span & {
  buckets: Bucket[]
  /** The same length of time just before, up to the same time of day. Missing for "All time". */
  previous?: Span
}

type Unit = 'hours' | 'days' | 'months'

const LABELS: Record<Unit, Intl.DateTimeFormatOptions> = {
  hours: { hour: 'numeric' },
  days: { month: 'short', day: 'numeric' },
  months: { month: 'short', year: 'numeric' },
}

const TITLES: Record<Unit, Intl.DateTimeFormatOptions> = {
  hours: { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' },
  days: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
  months: { month: 'long', year: 'numeric' },
}

/** Works out where a period and its chart columns start and end, in the time zone of `now`. */
export function getRange(
  period: Period,
  now: Temporal.ZonedDateTime,
  firstView: Temporal.Instant
): Range {
  const today = now.toPlainDate()
  const thisMonth = today.with({ day: 1 })

  const since = (first: Temporal.PlainDate, unit: Unit, length?: Temporal.DurationLike): Range => {
    const edges = getEdges(first, today, unit, now.timeZoneId)

    return {
      start: toSeconds(edges[0]),
      end: toSeconds(edges[edges.length - 1]),
      buckets: edges.slice(0, -1).map((edge, index) => ({
        start: toSeconds(edge),
        end: toSeconds(edges[index + 1]),
        label: edge.toLocaleString('en', LABELS[unit]),
        title: edge.toLocaleString('en', TITLES[unit]),
      })),
      previous: length
        ? {
            start: toSeconds(first.subtract(length).toZonedDateTime(now.timeZoneId)),
            end: toSeconds(now.subtract(length)),
          }
        : undefined,
    }
  }

  switch (period) {
    case 'today':
      return since(today, 'hours', { days: 1 })
    case '7d':
      return since(today.subtract({ days: 6 }), 'days', { days: 7 })
    case '30d':
      return since(today.subtract({ days: 29 }), 'days', { days: 30 })
    case '12mo':
      return since(thisMonth.subtract({ months: 11 }), 'months', { months: 12 })
    case 'all': {
      const first = firstView.toZonedDateTimeISO(now.timeZoneId).toPlainDate()
      const isShort = first.until(today).days <= 60
      return isShort ? since(first, 'days') : since(first.with({ day: 1 }), 'months')
    }
  }
}

/** The start of every hour, day or month from `first` to `last`, plus the end of the final one */
function getEdges(
  first: Temporal.PlainDate,
  last: Temporal.PlainDate,
  unit: Unit,
  timeZone: string
): Temporal.ZonedDateTime[] {
  const edges = []

  if (unit === 'hours') {
    const end = last.add({ days: 1 }).toZonedDateTime(timeZone)
    let time = first.toZonedDateTime(timeZone)
    for (; Temporal.ZonedDateTime.compare(time, end) < 0; time = time.add({ hours: 1 })) {
      edges.push(time)
    }
    return [...edges, end]
  }

  let date = first
  for (; Temporal.PlainDate.compare(date, last) <= 0; date = date.add({ [unit]: 1 })) {
    edges.push(date.toZonedDateTime(timeZone))
  }
  return [...edges, date.toZonedDateTime(timeZone)]
}

function toSeconds(time: Temporal.ZonedDateTime) {
  return Math.floor(time.epochMilliseconds / 1000)
}
