import { expect, it } from 'vitest'
import { getTicks } from '../src/chart.tsx'

it.each([
  [0, [0, 1]],
  [3, [0, 1, 2, 3]],
  [7, [0, 2, 4, 6, 8]],
  [1234, [0, 500, 1000, 1500]],
])('picks round numbers for the lines up to %i', (max, ticks) => {
  expect(getTicks(max)).toEqual(ticks)
})
