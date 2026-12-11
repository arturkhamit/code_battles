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
        <li key={m.battle_id} style={turn(i)} className="block-in flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg bg-surface-2 px-3 py-2.5" data-testid="match">
          <Badge tone={style.tone} icon={style.icon} className="w-[4.5rem] justify-center">
            {resultLabel[m.result] ?? m.result}
          </Badge>
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate text-sm font-medium text-text">{m.task?.name ?? (m.task ? `Task ${m.task.id}` : "Battle")}</p>
            <p className="truncate text-xs text-sub">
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
          <div className="flex items-center gap-4">
            {m.rating_delta !== null ? (
              <span className="flex items-center gap-2">
                <Delta value={m.rating_delta} />
                {m.rating_after !== null && <Rating value={m.rating_after} className="text-xs text-sub" />}
              </span>
            ) : (
              <Badge>{m.ranked ? "Not rated" : "Unranked"}</Badge>
            )}
            <span className="flex flex-col items-end text-xs text-sub">
              <time dateTime={m.finished_at}>{formatDate(m.finished_at)}</time>
              {own || !m.ranked ? (
                <Link to={`/battle/${m.battle_id}${own ? "" : "?role=spectator"}`} className="num text-sub hover:text-accent hover:underline" aria-label={`Battle ${m.battle_id}`}>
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
