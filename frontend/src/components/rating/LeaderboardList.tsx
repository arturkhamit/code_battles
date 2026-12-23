import { winRate } from "../../lib/rating"
import { turn } from "../../lib/ui"
import type { LeaderboardRow } from "../../types/rating"
import { Avatar, LeagueBadge, PlayerLink, Rating } from "./parts"

// after arihantcodes' 21st.dev Leaderboard Table: ranks 1-3 get a medal ring, the rest stay plain
const MEDAL: Record<number, string> = {
  1: "bg-gold/12 text-gold ring-gold/40",
  2: "bg-silver/10 text-silver ring-silver/35",
  3: "bg-bronze/12 text-bronze ring-bronze/40",
}

const RankChip = ({ rank }: { rank: number }) =>
  MEDAL[rank] ? (
    <span className={`num inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-inset ${MEDAL[rank]}`}>
      <span className="sr-only">Rank </span>{rank}
    </span>
  ) : (
    <span className="num inline-flex h-7 w-7 items-center justify-center text-sub"><span className="sr-only">Rank </span>{rank}</span>
  )

const Th = ({ children, right }: { children: string; right?: boolean }) => (
  <th scope="col" className={`px-3 py-2.5 font-medium ${right ? "text-right" : ""}`}>{children}</th>
)

const Table = ({ rows, me }: { rows: LeaderboardRow[]; me: string }) => (
  <div data-tour="leaderboard-list" className="hidden overflow-hidden rounded-lg ring-1 ring-card-border ring-inset md:block">
    <table className="w-full text-left text-sm">
      <caption className="sr-only">Players ranked by rating</caption>
      <thead className="bg-surface-2 text-xs text-sub">
        <tr>
          <th scope="col" className="w-16 px-3 py-2.5 text-center font-medium">#</th>
          <Th>Player</Th>
          <Th>League</Th>
          <Th right>Rating</Th>
          <Th right>Games</Th>
          <Th right>Win rate</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.username} data-tour={r.username === me ? "leaderboard-me" : undefined} style={turn(i)} className={`block-in border-t border-card-border transition-colors duration-150 ${r.username === me ? "bg-accent/10" : "hover:bg-surface-2/60"}`} aria-current={r.username === me ? "true" : undefined}>
            <td className="px-3 py-2 text-center"><RankChip rank={r.rank} /></td>
            <th scope="row" className="px-3 py-2.5 font-normal">
              <span className="flex items-center gap-2">
                <Avatar username={r.username} />
                <PlayerLink username={r.username} />
                {r.username === me && <span className="text-xs text-sub">(you)</span>}
              </span>
            </th>
            <td className="px-3 py-2.5"><LeagueBadge league={r.league} /></td>
            <td className="px-3 py-2.5 text-right font-semibold text-text"><Rating value={r.rating} provisional={r.provisional} /></td>
            <td className="num px-3 py-2.5 text-right text-sub">{r.games}</td>
            <td className="num px-3 py-2.5 text-right text-sub">{winRate(r.wins, r.games)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

/** Phones: a row is a card; the same data as the table, which is hidden there. */
const Cards = ({ rows, me }: { rows: LeaderboardRow[]; me: string }) => (
  <ol data-tour="leaderboard-list" className="flex flex-col gap-2 md:hidden" aria-label="Players ranked by rating">
    {rows.map((r, i) => (
      <li key={r.username} data-tour={r.username === me ? "leaderboard-me" : undefined} style={turn(i)} className={`block-in flex items-center gap-3 rounded-lg px-3 py-2 ${r.username === me ? "bg-accent/10 ring-1 ring-accent/40" : "bg-surface-2"}`}>
        <span className="shrink-0 text-sm"><RankChip rank={r.rank} /></span>
        <div className="min-w-0 flex-1">
          {/* a name identifies the player: it wraps, never truncates; the highlighted card already says "you" */}
          <div className="[overflow-wrap:anywhere]">
            <PlayerLink username={r.username} />
            {r.username === me && <span className="sr-only"> (you)</span>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <LeagueBadge league={r.league} size="md" />
            <span className="num text-xs text-sub">{r.games} games · {winRate(r.wins, r.games)}<span className="sr-only"> wins</span></span>
          </div>
        </div>
        <span className="shrink-0 text-lg font-semibold text-text"><Rating value={r.rating} provisional={r.provisional} /></span>
      </li>
    ))}
  </ol>
)

/** The ranking: a table from md up, cards on phones. `me` marks the signed-in player's row. */
export const LeaderboardList = ({ rows, me = "" }: { rows: LeaderboardRow[]; me?: string }) => (
  <>
    <Table rows={rows} me={me} />
    <Cards rows={rows} me={me} />
  </>
)
