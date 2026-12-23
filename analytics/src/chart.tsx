import { formatCount, formatNumber } from './format.ts'
import type { Bucket } from './range.ts'
import type { Counts } from './stats.ts'

/** On phones, only every other one is shown. */
const MAX_LABELS = 7

/** Visitors and page views over time. Visitors are drawn inside page views, as each has at least one. */
export function Chart({ buckets }: { buckets: (Bucket & Counts)[] }) {
  const ticks = getTicks(Math.max(...buckets.map(({ views }) => views)))
  const top = ticks[ticks.length - 1]
  const labelEvery = Math.ceil(buckets.length / MAX_LABELS)

  return (
    <figure>
      <div className="chart">
        {ticks.map((tick) => (
          <div className="tick" style={{ bottom: `${(tick / top) * 100}%` }}>
            <span>{formatNumber(tick)}</span>
          </div>
        ))}
        <div className="columns">
          {buckets.map(({ title, label, visitors, views }, index) => {
            // Labels start from the end, so that the current hour, day or month always has one
            const fromEnd = buckets.length - 1 - index

            return (
              <div
                className="column"
                role="img"
                tabIndex={0}
                aria-label={`${title}: ${formatCount(visitors, 'visitor')}, ${formatCount(views, 'page view')}`}
              >
                {views > visitors && (
                  <div className="bar views" style={{ height: `${(views / top) * 100}%` }} />
                )}
                <div className="bar visitors" style={{ height: `${(visitors / top) * 100}%` }} />
                {fromEnd % labelEvery === 0 && (
                  <span className={fromEnd % (2 * labelEvery) === 0 ? 'label' : 'label minor'}>
                    {label}
                  </span>
                )}
                <div className={index < buckets.length / 2 ? 'tooltip' : 'tooltip left'}>
                  {title}
                  <span>
                    <i className="key visitors" />
                    <b>{formatNumber(visitors)}</b> {visitors === 1 ? 'visitor' : 'visitors'}
                  </span>
                  <span>
                    <i className="key views" />
                    <b>{formatNumber(views)}</b> {views === 1 ? 'page view' : 'page views'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Visitors</th>
              <th>Views</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map(({ title, visitors, views }) => (
              <tr>
                <td>{title}</td>
                <td>{formatNumber(visitors)}</td>
                <td>{formatNumber(views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** Up to five round numbers, from 0 to at least `max`, for the lines behind the chart */
export function getTicks(max: number) {
  const roughStep = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const step = [1, 2, 5, 10].map((n) => n * magnitude).find((n) => n >= roughStep)
  const wholeStep = Math.max(step ?? 1, 1)
  const count = Math.max(Math.ceil(max / wholeStep), 1)

  return Array.from({ length: count + 1 }, (_, index) => index * wholeStep)
}
