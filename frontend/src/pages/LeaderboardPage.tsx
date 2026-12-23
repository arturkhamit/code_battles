import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { HowItWorks } from "../components/guide/HowItWorks"
import { DebouncedInput } from "../components/catalog/DebouncedInput"
import { LoadError } from "../components/rating/LoadError"
import { LeaderboardList } from "../components/rating/LeaderboardList"
import { Rating } from "../components/rating/parts"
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
import { inputClass, turn } from "../lib/ui"
import type { LeaderboardPage as Board } from "../types/rating"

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
        <div data-tour="leaderboard-filters" className="mb-4 grid grid-cols-[minmax(0,1fr)_9rem] gap-3 sm:grid-cols-[minmax(0,24rem)_12rem]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="lb-search" className="text-sm font-medium text-text">Player</label>
            <DebouncedInput id="lb-search" type="search" value={q} onCommit={(v) => update({ q: v.trim() })} placeholder="Username" autoComplete="off" className={inputClass} />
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
            <LeaderboardList rows={board.results} me={me} />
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
        <aside aria-label="Your place" data-tour="leaderboard-me" style={turn(4)} className="block-in sticky bottom-3 z-10 flex items-center gap-3 rounded-xl border border-accent/50 bg-sub-alt px-4 py-3 shadow-lg shadow-black/40 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span className="num text-sm text-sub">{board.me.rank == null ? "—" : `#${board.me.rank}`}</span>
          <Link to={`/players/${encodeURIComponent(me)}`} className="min-w-0 flex-1 truncate font-medium text-text hover:text-accent hover:underline">{me} <span className="text-xs font-normal text-sub">(you)</span></Link>
          <span className="num text-xs text-sub">{board.me.games} games</span>
          <Rating value={board.me.rating} provisional={myRating?.provisional} className="text-lg font-semibold text-text" />
        </aside>
      ) : !board.me && !filtered ? (
        <p data-tour="leaderboard-me" style={turn(4)} className="block-in text-sm text-sub">You are not on the list yet: <Link to="/ranked" className="text-accent hover:underline">play 3 ranked games</Link>.</p>
      ) : null)}
      {guide.tour}
    </div>
  )
}
