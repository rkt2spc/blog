/** Cloudflare's SQL API only has about 8 days, so longer periods would be incomplete. */
export const PERIODS = {
  today: 'Today',
  '7d': '7 days',
}

export type Period = keyof typeof PERIODS

/** Unix seconds. The end isn't included. */
export type Span = { start: number; end: number }

/** One column of the chart */
export type Bucket = Span & { label: string; title: string }

export type Range = Span & {
  buckets: Bucket[]
  /** Yesterday, up to the same time. Missing for 7 days, as there is nothing older. */
  previous?: Span
}

type Unit = 'hours' | 'days'

const LABELS: Record<Unit, Intl.DateTimeFormatOptions> = {
  hours: { hour: 'numeric' },
  days: { month: 'short', day: 'numeric' },
}

const TITLES: Record<Unit, Intl.DateTimeFormatOptions> = {
  hours: { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' },
  days: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
}

/** Works out where a period and its chart columns start and end, in the time zone of `now`. */
export function getRange(period: Period, now: Temporal.ZonedDateTime): Range {
  const today = now.startOfDay()
  const getDay = (offset: number) => today.add({ days: offset }).startOfDay()

  if (period === '7d') {
    const days = Array.from({ length: 8 }, (_, index) => getDay(index - 6))
    return split(days, 'days')
  }

  // Not always 24, because the clocks may change
  const count = Math.ceil(today.hoursInDay)
  const hours = Array.from({ length: count }, (_, index) => today.add({ hours: index }))

  return {
    ...split([...hours, getDay(1)], 'hours'),
    previous: { start: toSeconds(getDay(-1)), end: toSeconds(now.subtract({ days: 1 })) },
  }
}

/** The edges are the start of every chart column, plus the end of the last one. */
function split(edges: Temporal.ZonedDateTime[], unit: Unit): Range {
  return {
    start: toSeconds(edges[0]),
    end: toSeconds(edges[edges.length - 1]),
    buckets: edges.slice(0, -1).map((edge, index) => ({
      start: toSeconds(edge),
      end: toSeconds(edges[index + 1]),
      label: edge.toLocaleString('en', LABELS[unit]),
      title: edge.toLocaleString('en', TITLES[unit]),
    })),
  }
}

function toSeconds(time: Temporal.ZonedDateTime) {
  return Math.floor(time.epochMilliseconds / 1000)
}
