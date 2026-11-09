import { chartGeometry, formatDate, formatDelta } from "../../lib/rating"
import type { HistoryPoint } from "../../types/rating"
import { EmptyState } from "../ui/EmptyState"

/**
 * Rating after each rated game. The line is an SVG that stretches to the card (its stroke does not),
 * the numbers around it are plain text, and a table holds the same data for anyone who cannot see a line.
 */
export const RatingChart = ({ points }: { points: HistoryPoint[] }) => {
  const g = chartGeometry(points)
  if (!g) {
    return <EmptyState icon="chart" title="No rated games yet">The chart appears after the first ranked battle.</EmptyState>
  }
  const games = points.length - 1 // the first point is the starting rating
  const summary =
    points.length === 1
      ? `Rating chart: ${g.to}, no rated games yet.`
      : `Rating chart: from ${g.from} to ${g.to} over ${games} ${games === 1 ? "game" : "games"}, highest ${g.peak}.`
  const last = points[points.length - 1]
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-3">
        <div className="num flex w-10 shrink-0 flex-col justify-between py-0 text-right text-xs text-sub" aria-hidden="true">
          <span>{g.max}</span>
          <span>{g.min}</span>
        </div>
        <div className="relative h-40 min-w-0 flex-1 sm:h-48" role="img" aria-label={summary}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden="true">
            {[0, 50, 100].map((y) => (
              <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--color-card-border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            {points.length > 1 && (
              <>
                <polygon points={g.area} fill="var(--color-accent)" fillOpacity="0.12" />
                <polyline points={g.line} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          <span
            className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-accent"
            style={{ left: `${g.last.x}%`, top: `${g.last.y}%` }}
            aria-hidden="true"
          />
        </div>
      </div>
      <figcaption className="flex justify-between gap-3 pl-[3.25rem] text-xs text-sub">
        <span>{formatDate(points[0].at)}</span>
        <span>{formatDate(last.at)}</span>
      </figcaption>
      <details className="text-sm">
        <summary className="inline-flex min-h-8 cursor-pointer items-center text-accent hover:underline pointer-coarse:min-h-10">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-card-border">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Rating after each rated game, oldest first</caption>
            <thead className="sticky top-0 bg-sub-alt text-sub">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Date</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Rating</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i} className="border-t border-card-border">
                  <td className="px-3 py-1.5">{formatDate(p.at)}</td>
                  <td className="num px-3 py-1.5 text-right text-text">{p.rating}</td>
                  <td className="num px-3 py-1.5 text-right">{i === 0 ? "start" : formatDelta(p.delta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
