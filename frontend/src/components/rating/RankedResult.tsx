import { Link } from "react-router-dom"
import type { RatingOutcome } from "../../hooks/use-rating-result"
import { ordinal } from "../../lib/rating"
import { buttonClass } from "../../lib/ui"
import { Delta, PlayerLink } from "./parts"
import { Skeleton } from "../ui/Skeleton"

const outcomeText: Record<string, string> = { win: "Win", loss: "Loss", draw: "Draw", left: "Left" }

/** Places and rating change of a ranked battle, under the verdict. */
export const RankedResult = ({ outcome, username }: { outcome: RatingOutcome; username: string }) => {
  if (outcome.state === "waiting") {
    return (
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        <p className="text-sm text-sub">Counting the rating…</p>
        <Skeleton className="h-5 w-56 max-w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }
  if (outcome.state === "failed") {
    return (
      <p role="status" className="text-sm text-sub">
        Not rated: the rating of this battle is not counted (yet). If it is, it will show on{" "}
        <Link to={`/players/${encodeURIComponent(username)}`} className="text-accent hover:underline">your profile</Link>.
      </p>
    )
  }
  const rows = [...outcome.rows].sort((a, b) => a.place - b.place)
  const mine = rows.find((r) => r.username === username)
  return (
    <div className="flex flex-col gap-3">
      {mine && (
        <p className="num flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-semibold text-text" role="status" aria-live="polite">
          <span>
            Rating: {mine.rating_before} <span aria-label="to">&rarr;</span> {mine.rating_after}
          </span>
          <span className="inline-flex items-center">
            (<Delta value={mine.delta} />)
          </span>
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-card-border/80">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Places and rating changes</caption>
          <thead className="text-xs text-sub">
            <tr>
              <th scope="col" className="px-2 py-2 font-medium sm:px-3">Place</th>
              <th scope="col" className="px-2 py-2 font-medium sm:px-3">Player</th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">Rating</th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.username} className={`border-t border-card-border/80 ${r.username === username ? "bg-bg/40" : ""}`}>
                <td className="num px-2 py-2 whitespace-nowrap text-sub sm:px-3">{ordinal(r.place)}</td>
                <th scope="row" className="min-w-24 px-2 py-2 font-normal sm:px-3">
                  <PlayerLink username={r.username} />
                  {r.username === username && <span className="ml-1.5 text-xs text-sub">(you)</span>}
                  {outcomeText[r.outcome] && <span className="block text-xs text-sub">{outcomeText[r.outcome]}</span>}
                </th>
                <td className="num px-2 py-2 text-right text-xs whitespace-nowrap text-text sm:px-3 sm:text-sm">
                  <span className="max-sm:hidden">{r.rating_before} <span aria-label="to">&rarr;</span> </span>{r.rating_after}
                </td>
                <td className="px-2 py-2 text-right sm:px-3">
                  <Delta value={r.delta} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export const RankedActions = ({ taskId }: { taskId: number | null }) => (
  <>
    <Link to="/ranked" className={buttonClass("primary")}>Find another match</Link>
    <Link to="/leaderboard" className={buttonClass("secondary")}>Leaderboard</Link>
    <Link to={taskId ? `/training?task=${taskId}` : "/training"} className={buttonClass("ghost")}>Practice this task</Link>
  </>
)
