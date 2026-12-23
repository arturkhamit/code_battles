import { Link } from "react-router-dom"
import { formatDate, ordinal, resultLabel } from "../../lib/rating"
import { turn } from "../../lib/ui"
import type { MatchResult, MatchRow } from "../../types/rating"
import { Badge, type BadgeTone } from "../ui/Badge"
import type { IconName } from "../ui/Icon"
import { Delta, PlayerLink, Rating } from "./parts"

const resultStyle: Record<MatchResult, { tone: BadgeTone; icon: IconName }> = {
  win: { tone: "win", icon: "trophy" },
  loss: { tone: "loss", icon: "x" },
  draw: { tone: "draw", icon: "minus" },
  left: { tone: "neutral", icon: "logout" },
}

/** own: the matches of the signed-in user, whose battle opens with its result (only a participant may see it; a ranked battle is closed to spectators). */
export const MatchList = ({ matches, own = false }: { matches: MatchRow[]; own?: boolean }) => (
  <ul className="flex flex-col gap-2">
    {matches.map((m, i) => {
      const style = resultStyle[m.result] ?? { tone: "neutral" as const, icon: "dot" as const }
      return (
        <li key={m.battle_id} style={turn(i)} className="block-in grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-lg bg-surface-2 px-3 py-2.5 sm:flex" data-testid="match">
          <Badge tone={style.tone} icon={style.icon} className="w-[4.5rem] justify-center max-sm:order-1">
            {resultLabel[m.result] ?? m.result}
          </Badge>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text max-sm:line-clamp-2 sm:truncate">{m.task?.name ?? (m.task ? `Task ${m.task.id}` : "Battle")}</p>
            <p className="truncate text-xs text-sub pointer-coarse:-my-2 pointer-coarse:py-2 pointer-coarse:[&_a]:py-2">
              {m.opponents.length > 0 ? (
                <>
                  vs{" "}
                  {m.opponents.map((o, i) => (
                    <span key={o.username}>
                      {i > 0 && ", "}
                      <PlayerLink username={o.username} className="text-xs font-normal text-sub" />
                    </span>
                  ))}
                </>
              ) : (
                "No opponents"
              )}
              {m.players_count > 2 && m.place !== null && ` · ${ordinal(m.place)} of ${m.players_count}`}
            </p>
          </div>
          <div className="contents sm:flex sm:items-center sm:gap-4">
            {m.rating_delta !== null ? (
              <span className="flex items-center justify-end gap-2">
                {m.rating_delta === 0 ? <span className="text-xs text-sub">No change</span> : <Delta value={m.rating_delta} />}
                {m.rating_after !== null && <Rating value={m.rating_after} className="text-xs text-sub" />}
              </span>
            ) : (
              <Badge className="justify-self-end">{m.ranked ? "Not rated" : "Unranked"}</Badge>
            )}
            <span className="flex items-center justify-end gap-2 text-xs whitespace-nowrap text-sub max-sm:order-2 sm:w-24 sm:flex-col sm:items-end sm:gap-0">
              <time dateTime={m.finished_at}>{formatDate(m.finished_at)}</time>
              {own || !m.ranked ? (
                <Link to={`/battle/${m.battle_id}${own ? "" : "?role=spectator"}`} className="num text-sub hover:text-accent hover:underline pointer-coarse:-my-2 pointer-coarse:py-2" aria-label={`Battle ${m.battle_id}`}>
                  #{m.battle_id}
                </Link>
              ) : (
                <span className="num">#{m.battle_id}</span>
              )}
            </span>
          </div>
        </li>
      )
    })}
  </ul>
)
