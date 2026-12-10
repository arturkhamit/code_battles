import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { HowItWorks } from "../components/guide/HowItWorks"
import { DebouncedInput } from "../components/catalog/DebouncedInput"
import { LoadError } from "../components/rating/LoadError"
import { Avatar, LeagueBadge, PlayerLink, Rating } from "../components/rating/parts"
import { Button } from "../components/ui/Button"
import { Card } from "../components/ui/Card"
import { EmptyState } from "../components/ui/EmptyState"
import { PageHeader } from "../components/ui/PageHeader"
import { Select } from "../components/ui/Select"
import { Skeleton } from "../components/ui/Skeleton"
import { useAuthContext } from "../hooks/auth-context"
import { useMyRating } from "../hooks/my-rating-context"
import { useGuide } from "../hooks/use-guide"
import { usePageTitle } from "../hooks/use-page-title"
import type { ApiError } from "../lib/api"
import { fetchLeaderboard } from "../lib/ratings"
import { winRate } from "../lib/rating"
import { inputClass } from "../lib/ui"
import type { LeaderboardPage as Board, LeaderboardRow } from "../types/rating"

const PAGE = 20

const LEAGUES = [
  { value: "", label: "All leagues" },
  { value: "master", label: "Master" },
  { value: "diamond", label: "Diamond" },
  { value: "platinum", label: "Platinum" },
  { value: "gold", label: "Gold" },
  { value: "silver", label: "Silver" },
  { value: "bronze", label: "Bronze" },
]

type Loaded = { key: string; board: Board } | { key: string; error: ApiError }

// after arihantcodes' 21st.dev Leaderboard Table: ranks 1-3 get a medal ring, the rest stay plain
const MEDAL: Record<number, string> = {
  1: "bg-gold/12 text-gold ring-gold/40",
  2: "bg-silver/10 text-silver ring-silver/35",
  3: "bg-bronze/12 text-bronze ring-bronze/40",
}

const RankChip = ({ rank }: { rank: number }) =>
  MEDAL[rank] ? (
    <span className={`num inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-1 ring-inset ${MEDAL[rank]}`}>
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
        {rows.map((r) => (
          <tr key={r.username} data-tour={r.username === me ? "leaderboard-me" : undefined} className={`border-t border-card-border transition-colors duration-150 ${r.username === me ? "bg-accent/10" : "hover:bg-surface-2/60"}`} aria-current={r.username === me ? "true" : undefined}>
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
    {rows.map((r) => (
      <li key={r.username} data-tour={r.username === me ? "leaderboard-me" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${r.username === me ? "bg-accent/10 ring-1 ring-accent/40" : "bg-surface-2"}`}>
        <span className="shrink-0 text-sm"><RankChip rank={r.rank} /></span>
        <div className="min-w-0 flex-1">
          {/* a name identifies the player: it wraps, never truncates; the highlighted card already says "you" */}
          <div className="[overflow-wrap:anywhere]">
            <PlayerLink username={r.username} />
            {r.username === me && <span className="sr-only"> (you)</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <LeagueBadge league={r.league} />
            <span className="num text-xs text-sub">{r.games} games · {winRate(r.wins, r.games)} wins</span>
          </div>
        </div>
        <span className="shrink-0 text-lg font-semibold text-text"><Rating value={r.rating} provisional={r.provisional} /></span>
      </li>
    ))}
  </ol>
)

export const LeaderboardPage = () => {
  usePageTitle("Leaderboard")
  const { auth } = useAuthContext()
  const { me: myRating } = useMyRating()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const q = params.get("q")?.trim() ?? ""
  const league = LEAGUES.some((l) => l.value === params.get("league")) ? (params.get("league") ?? "") : ""
  const page = Math.max(1, Number(params.get("page")) || 1)
  const me = auth.status === "authenticated" ? auth.user.username : ""
  const authed = auth.status === "authenticated"
  const key = `${q}|${league}|${page}|${authed}|${tick}`

  useEffect(() => {
    if (auth.status === "loading") return
    let cancelled = false
    fetchLeaderboard({ limit: PAGE, offset: (page - 1) * PAGE, league, q }).then((r) => {
      if (!cancelled) setLoaded(r.ok ? { key, board: r.data } : { key, error: r.error })
    })
    return () => {
      cancelled = true
    }
  }, [key, page, league, q, auth.status])

  // the answer on screen is stale while the one for the current filters is on its way
  const loading = auth.status === "loading" || loaded === null || loaded.key !== key
  const board = loaded && "board" in loaded ? loaded.board : null
  const error = !loading && loaded && "error" in loaded ? loaded.error : null

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!("page" in patch)) next.delete("page")
    setParams(next, { replace: true })
  }
  const filtered = Boolean(q || league)
  const pages = board ? Math.max(1, Math.ceil(board.count / PAGE)) : 1
  const guide = useGuide("leaderboard", { ready: !loading && board !== null })
  const meOnPage = board?.results.some((r) => r.username === me) ?? false

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader title="Leaderboard" actions={<HowItWorks guide={guide} />}>
        The best players by rating. A player appears after 3 ranked games.
      </PageHeader>
      <Card>
        <div data-tour="leaderboard-filters" className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,24rem)_12rem]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="lb-search" className="text-sm font-medium text-text">Player</label>
            <DebouncedInput id="lb-search" type="search" value={q} onCommit={(v) => update({ q: v.trim() })} placeholder="Search by username" autoComplete="off" className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="lb-league" className="text-sm font-medium text-text">League</label>
            <Select id="lb-league" value={league} onChange={(v) => update({ league: v })} options={LEAGUES} />
          </div>
        </div>

        {loading && (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading the leaderboard">
            {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        )}
        {error && <LoadError error={error} what="The leaderboard" onRetry={() => setTick((n) => n + 1)} />}
        {!loading && board && (board.results.length === 0 ? (
          <EmptyState title={filtered ? "No players match these filters" : "Nobody is on the leaderboard yet"}
            action={filtered ? <Button size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear filters</Button> : <Link to="/ranked" className="text-accent hover:underline">Play the first ranked games</Link>}>
            {filtered ? "Try another name or league." : "Three ranked games put you on it."}
          </EmptyState>
        ) : (
          <>
            <Table rows={board.results} me={me} />
            <Cards rows={board.results} me={me} />
            {pages > 1 && (
              <nav className="mt-4 flex items-center justify-between gap-3 text-sm text-sub" aria-label="Leaderboard pages">
                <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
                <span className="num">Page {page} of {pages}</span>
                <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Next</Button>
              </nav>
            )}
          </>
        ))}
      </Card>

      {authed && board && !loading && (board.me && !meOnPage ? (
        <aside aria-label="Your place" data-tour="leaderboard-me" className="sticky bottom-3 z-10 flex items-center gap-3 rounded-xl border border-accent/50 bg-sub-alt px-4 py-3 shadow-lg shadow-black/40 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span className="num text-sm text-sub">{board.me.rank == null ? "—" : `#${board.me.rank}`}</span>
          <Link to={`/players/${encodeURIComponent(me)}`} className="min-w-0 flex-1 truncate font-medium text-text hover:text-accent hover:underline">{me} <span className="text-xs font-normal text-sub">(you)</span></Link>
          <span className="num text-xs text-sub">{board.me.games} games</span>
          <Rating value={board.me.rating} provisional={myRating?.provisional} className="font-mono text-lg font-bold text-text" />
        </aside>
      ) : !board.me && !filtered ? (
        <p data-tour="leaderboard-me" className="text-sm text-sub">You are not on the list yet: <Link to="/ranked" className="text-accent hover:underline">play 3 ranked games</Link>.</p>
      ) : null)}
      {guide.tour}
    </div>
  )
}
