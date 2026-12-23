import { LADDER, ladderPercent } from "../../lib/rating"
import type { PlayerProfile } from "../../types/rating"
import { LeagueBadge, Rating } from "./parts"

/**
 * The league ladder as a staged bar (after dhxwhy's 21st.dev Staged Progress Bar): every league is a segment
 * as wide as its rating span, the fill ends at your rating, the pill on its tip says where you are and what is next.
 */
export const LeagueProgress = ({ p }: { p: Pick<PlayerProfile, "rating" | "league" | "next_league"> }) => {
  const value = ladderPercent(p.rating)
  const span = LADDER[LADDER.length - 1].to - LADDER[0].from
  const left = p.next_league ? Math.max(0, p.next_league.at - p.rating) : 0
  const said = p.next_league ? `${left} to ${p.next_league.label}` : "Top league"
  const current = LADDER.findIndex((l) => l.key === p.league.key)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-7">
        {/* the pill slides with the tip by the same share of its own width, so it never leaves the bar */}
        <span
          style={{ left: `${value}%`, transform: `translateX(-${value}%)` }}
          className="num absolute top-0 inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-3 px-2.5 text-xs font-medium whitespace-nowrap text-text"
        >
          {p.league.label}
          <span className="font-normal text-text/75">{said}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="League ladder"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-valuetext={`${p.league.label}, ${p.next_league ? `${left} points to ${p.next_league.label}` : "top league reached"}`}
        className="relative h-2.5 overflow-hidden rounded-full"
      >
        <div className="absolute inset-0 flex gap-0.5" aria-hidden="true">
          {LADDER.map((l) => (
            <span key={l.key} style={{ width: `${((l.to - l.from) / span) * 100}%` }} className="h-full rounded-full bg-input-bg" />
          ))}
        </div>
        <div className="absolute inset-y-0 left-0 rounded-full bg-main transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ width: `${value}%` }} />
      </div>
      <ol className="flex" aria-hidden="true">
        {LADDER.map((l, i) => (
          <li key={l.key} style={{ width: `${((l.to - l.from) / span) * 100}%` }} className={`truncate pr-0.5 text-[11px] ${i === current ? "" : "max-[359px]:invisible"} sm:text-xs ${i === current ? "font-medium text-text" : i < current ? "text-main" : "text-sub"}`}>
            {l.label}
          </li>
        ))}
      </ol>
    </div>
  )
}

export const RatingFigure = ({ p }: { p: Pick<PlayerProfile, "rating" | "provisional" | "league"> }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <Rating value={p.rating} provisional={p.provisional} className="text-4xl font-semibold tracking-tight text-text" />
    <LeagueBadge league={p.league} />
  </div>
)
