import { leagueProgress } from "../../lib/rating"
import type { PlayerProfile } from "../../types/rating"
import { LeagueBadge, Rating } from "./parts"

/** The way up to the next league; at the top league there is nothing to show. */
export const LeagueProgress = ({ p }: { p: Pick<PlayerProfile, "rating" | "league" | "next_league"> }) => {
  if (!p.next_league) return <p className="text-xs text-sub">Top league reached.</p>
  const share = leagueProgress(p.rating, p.league.key, p.next_league.at)
  const left = Math.max(0, p.next_league.at - p.rating)
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-label={`Progress to ${p.next_league.label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={`${left} points to ${p.next_league.label}`}
        className="h-2 overflow-hidden rounded-full bg-input-bg"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${share * 100}%` }} />
      </div>
      <p className="num text-xs text-sub">
        {left} to {p.next_league.label} ({p.next_league.at})
      </p>
    </div>
  )
}

export const RatingFigure = ({ p }: { p: Pick<PlayerProfile, "rating" | "provisional" | "league"> }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <Rating value={p.rating} provisional={p.provisional} className="font-mono text-4xl font-bold text-text" />
    <LeagueBadge league={p.league} />
  </div>
)
