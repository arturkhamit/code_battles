import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { HowItWorks } from "../components/guide/HowItWorks"
import { LoadError } from "../components/rating/LoadError"
import { MatchList } from "../components/rating/MatchList"
import { LeagueProgress, RatingFigure } from "../components/rating/RatingCard"
import { Badge } from "../components/ui/Badge"
import { Button } from "../components/ui/Button"
import { Card } from "../components/ui/Card"
import { EmptyState } from "../components/ui/EmptyState"
import { Icon } from "../components/ui/Icon"
import { PageHeader } from "../components/ui/PageHeader"
import { Segmented } from "../components/ui/Segmented"
import { Skeleton } from "../components/ui/Skeleton"
import { useAuthContext } from "../hooks/auth-context"
import { useGuide } from "../hooks/use-guide"
import { useMyRating } from "../hooks/my-rating-context"
import { usePageTitle } from "../hooks/use-page-title"
import { useMatchmakingQueue } from "../hooks/use-queue"
import type { ApiError } from "../lib/api"
import { fetchMatches } from "../lib/ratings"
import { buttonClass } from "../lib/ui"
import type { QueueMode, QueueStatus } from "../types/matchmaking"
import type { MatchRow } from "../types/rating"

const MODES: { value: QueueMode; label: string }[] = [
  { value: "duel", label: "Duel" },
  { value: "ffa", label: "Free for all" },
]

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`

/** Seconds waited: the server's count from the last poll, ticking on this page's clock in between. */
const useWaited = (status: QueueStatus | null) => {
  const [ticks, setTicks] = useState(0)
  const [seen, setSeen] = useState(status)
  if (seen !== status) {
    setSeen(status)
    setTicks(0)
  }
  useEffect(() => {
    const t = setInterval(() => setTicks((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [status])
  return (status?.waited_seconds ?? 0) + ticks
}

const SearchingCard = ({ status, onCancel }: { status: QueueStatus | null; onCancel: () => void }) => {
  const waited = useWaited(status)
  const size = status?.queue_size
  return (
    <Card variant="highlight" title="Searching for a match" aria-label="Searching for a match">
      <div className="flex flex-col gap-4">
        <p className="num text-4xl font-semibold tracking-tight text-text" role="timer" aria-label="Time in the queue">
          {clock(waited)}
        </p>
        {/* announced when it changes (every 2 s at most), the clock above is not */}
        <div aria-live="polite" className="flex flex-col gap-1 text-sm text-sub">
          <p>
            {status?.mode === "ffa" ? "Free for all" : "Duel"}
            {typeof status?.queue_size === "number" && ` · ${size} ${size === 1 ? "player" : "players"} searching`}
          </p>
          <p>
            Looking for rating{" "}
            <span className="num text-text">
              {typeof status?.window !== "number" ? "any rating" : status.rating !== undefined ? `${status.rating - status.window}–${status.rating + status.window}` : `±${status.window}`}
            </span>
            <span className="text-sub"> · the range widens while you wait</span>
          </p>
        </div>
        <div>
          <Button variant="danger" icon="x" onClick={onCancel}>
            Cancel search
          </Button>
        </div>
      </div>
    </Card>
  )
}

const RecentMatches = ({ username }: { username: string }) => {
  const [state, setState] = useState<{ matches: MatchRow[] } | { error: ApiError } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    fetchMatches(username, 5, 0, true).then((r) => {
      if (!cancelled) setState(r.ok ? { matches: r.data.results } : { error: r.error })
    })
    return () => {
      cancelled = true
    }
  }, [username, tick])
  return (
    <Card order={2} data-tour="ranked-recent" title="Recent matches" aside={<Link to={`/players/${encodeURIComponent(username)}`} className="text-sm text-accent hover:underline">All matches</Link>}>
      {!state && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading matches">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      )}
      {state && "error" in state && <LoadError error={state.error} what="Match history" onRetry={() => { setState(null); setTick((n) => n + 1) }} />}
      {state && "matches" in state && (state.matches.length === 0 ? (
        <EmptyState title="No ranked matches yet">Find a match and your results will show up here.</EmptyState>
      ) : (
        <MatchList matches={state.matches} own />
      ))}
    </Card>
  )
}

export const RankedPage = () => {
  usePageTitle("Ranked")
  const { auth } = useAuthContext()
  const { me, error: meError, refresh } = useMyRating()
  const navigate = useNavigate()
  const [mode, setMode] = useState<QueueMode>("duel")
  const queue = useMatchmakingQueue((id) => navigate(`/battle/${id}`))
  const { resume } = queue
  const guide = useGuide("ranked", { ready: me !== null })

  const authed = auth.status === "authenticated"
  useEffect(() => {
    if (authed) void resume()
  }, [authed, resume])
  useEffect(() => refresh(), [refresh]) // the battle in progress may have ended since the header asked

  if (auth.status === "loading") {
    return <div className="flex flex-col gap-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-48" /></div>
  }

  const busy = queue.phase === "joining" || queue.phase === "searching"
  const found = queue.status?.status === "matched"
  const matchmakingOff = queue.error?.unavailable

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader title="Ranked" actions={<HowItWorks guide={guide} />}>
        Play rated battles against players of your level. Your rating changes after every game.
      </PageHeader>

      {!authed ? (
        <Card variant="highlight" title="Sign in to play ranked">
          <p className="mb-4 max-w-prose text-sm text-sub">Ranked battles need an account: your rating is kept on it. The leaderboard and player profiles are open to everyone.</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/login" state={{ from: "/ranked" }} className={buttonClass("primary")}>Sign in</Link>
            <Link to="/register" className={buttonClass("secondary")}>Create account</Link>
            <Link to="/leaderboard" className={buttonClass("ghost")}>See the leaderboard</Link>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(20rem,26rem)_1fr]">
          <div className="flex flex-col gap-4">
            {me?.active_battle_id && !busy && (
              <Card variant="highlight" className="gap-2">
                <p className="text-sm text-text">You have a battle in progress.</p>
                <div><Link to={`/battle/${me.active_battle_id}`} className={buttonClass("primary")}>Return to battle</Link></div>
              </Card>
            )}

            {me?.active_battle_id && !busy ? null : queue.phase === "searching" || found ? (
              <SearchingCard status={queue.status} onCancel={queue.cancel} />
            ) : (
              <Card title="Find a match">
                <div className="flex flex-col gap-4">
                  {queue.phase === "timeout" && (
                    <div role="status" className="flex animate-appear items-start gap-2 rounded-lg bg-warn/10 p-3 text-sm text-warn">
                      <Icon name="clock" className="mt-0.5 h-4 w-4" />
                      <p>Nobody was found this time. Few players are online at the moment, try again or play an unranked battle.</p>
                    </div>
                  )}
                  {queue.error && !matchmakingOff && (
                    <div role="alert" className="rounded-lg border border-error/40 bg-error/10 p-3 text-sm text-error">
                      <p className="font-medium">{queue.error.message}</p>
                      {queue.error.battleId && (
                        <Link to={`/battle/${queue.error.battleId}`} className="mt-1 inline-block font-semibold underline">Return to the battle</Link>
                      )}
                    </div>
                  )}
                  {matchmakingOff && (
                    <div className="flex items-center gap-2 text-sm text-sub"><Badge>Coming soon</Badge> Matchmaking is not available right now.</div>
                  )}
                  <div data-tour="ranked-mode" className="flex flex-col gap-2">
                    <p id="mode-label" className="text-sm font-medium text-text">Mode</p>
                    <Segmented name="mode" labelledBy="mode-label" value={mode} onChange={setMode} options={MODES} disabled={busy} />
                    <p className="text-xs text-sub">
                      {mode === "duel" ? "Two players, 30 minutes, one task." : "Three or four players, 30 minutes. The first to solve it wins; others are placed after."}
                    </p>
                  </div>
                  <div>
                    <Button data-tour="ranked-find" variant="primary" icon="swords" className="w-full min-h-12 text-base" loading={queue.phase === "joining"} onClick={() => queue.join(mode)}>
                      {queue.phase === "timeout" ? "Search again" : "Find match"}
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            <Card order={1} data-tour="ranked-rating" title="Your rating">
              {!me && !meError && (
                <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading your rating">
                  <Skeleton className="h-10 w-40" />
                  <Skeleton className="h-2 w-full" />
                </div>
              )}
              {meError && !me && <LoadError error={meError} what="Ranked" onRetry={refresh} />}
              {me && (
                <div className="block-in flex flex-col gap-3">
                  <RatingFigure p={me} />
                  <LeagueProgress p={me} />
                  <p className="text-xs text-sub">
                    {me.provisional ? "Provisional: the number settles after 10 rated games." : `Peak ${me.peak_rating}`}
                    {me.rank !== null && <span className="num"> · rank #{me.rank}</span>}
                  </p>
                </div>
              )}
            </Card>
          </div>
          <RecentMatches username={auth.user.username} />
        </div>
      )}
      {guide.tour}
    </div>
  )
}
