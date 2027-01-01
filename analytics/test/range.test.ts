import { expect, it } from 'vitest'
import { getRange } from '../src/range.ts'

function toLocal(seconds: number, timeZone: string) {
  return Temporal.Instant.fromEpochMilliseconds(seconds * 1000)
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime()
    .toString({ smallestUnit: 'minute' })
}

it('starts days at midnight in the viewer’s time zone', () => {
  const now = Temporal.ZonedDateTime.from('2026-12-23T12:20[Asia/Ho_Chi_Minh]')
  const { start, end, previous, buckets } = getRange('7d', now)

  expect(toLocal(start, now.timeZoneId)).toBe('2026-12-17T00:00')
  expect(toLocal(end, now.timeZoneId)).toBe('2026-12-24T00:00')
  expect(previous).toBeUndefined()
  expect(buckets.map(({ label }) => label)).toEqual([
    'Dec 17',
    'Dec 18',
    'Dec 19',
    'Dec 20',
    'Dec 21',
    'Dec 22',
    'Dec 23',
  ])
})

it('compares today with yesterday, up to the same time', () => {
  const now = Temporal.ZonedDateTime.from('2026-12-23T12:20[Asia/Ho_Chi_Minh]')
  const { start, end, previous, buckets } = getRange('today', now)

  expect(toLocal(start, now.timeZoneId)).toBe('2026-12-23T00:00')
  expect(toLocal(end, now.timeZoneId)).toBe('2026-12-24T00:00')
  expect(toLocal(previous!.start, now.timeZoneId)).toBe('2026-12-22T00:00')
  expect(toLocal(previous!.end, now.timeZoneId)).toBe('2026-12-22T12:20')
  expect(buckets).toHaveLength(24)
})

it.each([
  ['2026-11-01T18:00[America/New_York]', 25],
  ['2026-03-08T18:00[America/New_York]', 23],
  ['2026-09-06T18:00[America/Santiago]', 23], // has no midnight
  ['2026-04-05T18:00[Australia/Lord_Howe]', 25], // half an hour longer than usual
])('leaves no gaps and no overlaps when the clocks change: %s', (time, hours) => {
  const now = Temporal.ZonedDateTime.from(time)
  const today = getRange('today', now)
  const week = getRange('7d', now)

  expect(today.buckets).toHaveLength(hours)
  expect(week.buckets).toHaveLength(7)

  for (const { start, end, buckets } of [today, week]) {
    expect(buckets[0].start).toBe(start)
    expect(buckets.at(-1)!.end).toBe(end)
    buckets.slice(1).forEach((bucket, index) => expect(bucket.start).toBe(buckets[index].end))
    buckets.forEach((bucket) => expect(bucket.end).toBeGreaterThan(bucket.start))
  }
})
