import { expect, it } from 'vitest'
import { getRange } from '../src/range.ts'

const longAgo = Temporal.Instant.from('2020-01-15T00:00Z')

function toLocal(seconds: number, timeZone: string) {
  return Temporal.Instant.fromEpochMilliseconds(seconds * 1000)
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime()
    .toString({ smallestUnit: 'minute' })
}

it('starts days at midnight in the viewer’s time zone', () => {
  const now = Temporal.ZonedDateTime.from('2026-12-23T12:20[Asia/Ho_Chi_Minh]')
  const { start, end, previous, buckets } = getRange('7d', now, longAgo)

  expect(toLocal(start, now.timeZoneId)).toBe('2026-12-17T00:00')
  expect(toLocal(end, now.timeZoneId)).toBe('2026-12-24T00:00')
  expect(buckets.map(({ label }) => label)).toEqual([
    'Dec 17',
    'Dec 18',
    'Dec 19',
    'Dec 20',
    'Dec 21',
    'Dec 22',
    'Dec 23',
  ])

  // Compared with the same number of days, and only up to the same time of day
  expect(toLocal(previous!.start, now.timeZoneId)).toBe('2026-12-10T00:00')
  expect(toLocal(previous!.end, now.timeZoneId)).toBe('2026-12-16T12:20')
})

it('leaves no gaps and no overlaps when the clocks change', () => {
  const now = Temporal.ZonedDateTime.from('2026-11-01T18:00[America/New_York]')

  const hours = getRange('today', now, longAgo).buckets
  expect(hours).toHaveLength(25)

  for (const { buckets } of [getRange('today', now, longAgo), getRange('30d', now, longAgo)]) {
    buckets.slice(1).forEach(({ start }, index) => expect(start).toBe(buckets[index].end))
  }
})

it('shows whole months for a year', () => {
  const now = Temporal.ZonedDateTime.from('2026-12-31T23:59[UTC]')
  const { start, end, previous, buckets } = getRange('12mo', now, longAgo)

  expect(buckets).toHaveLength(12)
  expect(toLocal(start, 'UTC')).toBe('2026-01-01T00:00')
  expect(toLocal(end, 'UTC')).toBe('2027-01-01T00:00')
  expect(toLocal(previous!.start, 'UTC')).toBe('2025-01-01T00:00')
})

it('picks days or months for all time, depending on the first view', () => {
  const now = Temporal.ZonedDateTime.from('2026-12-23T12:20[UTC]')

  const short = getRange('all', now, Temporal.Instant.from('2026-12-20T09:00Z'))
  expect(short.buckets.map(({ label }) => label)).toEqual(['Dec 20', 'Dec 21', 'Dec 22', 'Dec 23'])
  expect(short.previous).toBeUndefined()

  const long = getRange('all', now, Temporal.Instant.from('2026-09-20T09:00Z'))
  expect(long.buckets.map(({ title }) => title)).toEqual([
    'September 2026',
    'October 2026',
    'November 2026',
    'December 2026',
  ])
})
