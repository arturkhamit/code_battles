import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { LoadError } from "../components/rating/LoadError"
import { MatchList } from "../components/rating/MatchList"
import { Avatar, FormDots, LeagueBadge, Rating } from "../components/rating/parts"
import { LeagueProgress } from "../components/rating/RatingCard"
import { RatingChart } from "../components/rating/RatingChart"
import { Button } from "../components/ui/Button"
import { Card } from "../components/ui/Card"
import { EmptyState } from "../components/ui/EmptyState"
import { Skeleton } from "../components/ui/Skeleton"
import { useAuthContext } from "../hooks/auth-context"
import { usePageTitle } from "../hooks/use-page-title"
import type { ApiError } from "../lib/api"
import { fetchHistory, fetchMatches, fetchPlayer } from "../lib/ratings"
import { formatDate, winRate } from "../lib/rating"
import { buttonClass } from "../lib/ui"
import type { HistoryPoint, MatchRow, PlayerProfile } from "../types/rating"

const MATCHES = 10

/** One request, with its own loading and error: a slow history must not hide the header. */
type Remote<T> = { data: T } | { error: ApiError } | null

const useRemote = <T,>(load: () => Promise<{ ok: true; data: T } | { ok: false; error: ApiError }>, deps: unknown[]) => {
  const [state, setState] = useState<{ deps: string; value: Remote<T> }>({ deps: "", value: null })
  const [tick, setTick] = useState(0)
  const key = JSON.stringify([...deps, tick])
  useEffect(() => {
    let cancelled = false
    load().then((r) => {
      if (!cancelled) setState({ deps: key, value: r.ok ? { data: r.data } : { error: r.error } })
    })
    return () => {
      cancelled = true
    }
    // load is rebuilt on every render; key says when the request really changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { value: state.deps === key ? state.value : null, retry: () => setTick((n) => n + 1) }
}

const Stat = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0 rounded-lg bg-surface-2 px-3 py-2.5">
    <dt className="text-xs text-sub">{label}</dt>
    <dd className="num mt-0.5 text-lg font-semibold text-text">{children}</dd>
  </div>
)

const Header = ({ p }: { p: PlayerProfile }) => (
  <Card>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <Avatar username={p.username} className="h-16 w-16 text-2xl" />
      <div className="min-w-0 flex-1 basis-56">
        <h1 className="text-2xl leading-8 font-semibold break-all text-text">{p.username}</h1>
        <p className="mt-0.5 text-sm text-sub">Member since {formatDate(p.member_since)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <LeagueBadge league={p.league} />
          <span className="num text-sm text-sub">{p.rank !== null ? `Rank #${p.rank}` : "Not ranked yet"}</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:items-end">
        <Rating value={p.rating} provisional={p.provisional} className="font-mono text-5xl leading-none font-bold text-text" />
        <p className="num text-xs text-sub">Peak {p.peak_rating}</p>
      </div>
    </div>
    <div className="mt-4 max-w-md">
      <LeagueProgress p={p} />
    </div>
  </Card>
)

const Stats = ({ p }: { p: PlayerProfile }) => (
  <Card title="Statistics">
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      <Stat label="Games">{p.games}</Stat>
      <Stat label="Wins">{p.wins}</Stat>
      <Stat label="Draws">{p.draws}</Stat>
      <Stat label="Losses">{p.losses}</Stat>
      <Stat label="Win rate">{winRate(p.wins, p.games)}</Stat>
      <div className="col-span-2 min-w-0 rounded-lg bg-surface-2 px-3 py-2.5 sm:col-span-3 lg:col-span-6">
        <dt className="mb-1.5 text-xs text-sub">Recent form, newest first</dt>
        <dd><FormDots form={p.recent_form ?? []} /></dd>
      </div>
    </dl>
  </Card>
)

const History = ({ username }: { username: string }) => {
  const h = useRemote(() => fetchHistory(username, 100), [username])
  return (
    <Card title="Rating history">
      {!h.value && <Skeleton className="h-48 rounded-lg" />}
      {h.value && "error" in h.value && <LoadError error={h.value.error} what="The rating chart" onRetry={h.retry} />}
      {h.value && "data" in h.value && <RatingChart points={h.value.data.points as HistoryPoint[]} />}
    </Card>
  )
}

const Matches = ({ username }: { username: string }) => {
  const { auth } = useAuthContext()
  const own = auth.status === "authenticated" && auth.user.username === username
  const [page, setPage] = useState(0)
  const m = useRemote(() => fetchMatches(username, MATCHES, page * MATCHES), [username, page])
  const data = m.value && "data" in m.value ? m.value.data : null
  return (
    <Card title="Matches">
      {!m.value && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading matches">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      )}
      {m.value && "error" in m.value && <LoadError error={m.value.error} what="Match history" onRetry={m.retry} />}
      {data && (data.results.length === 0 ? (
        <EmptyState icon="swords" title="No matches yet">Finished battles of this player show up here.</EmptyState>
      ) : (
        <MatchList matches={data.results as MatchRow[]} own={own} />
      ))}
      {data && data.count > MATCHES && (
        <nav className="mt-3 flex items-center justify-between text-xs text-sub" aria-label="Match pages">
          <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</Button>
          <span className="num">{page * MATCHES + 1}–{Math.min((page + 1) * MATCHES, data.count)} of {data.count}</span>
          <Button size="sm" variant="ghost" disabled={(page + 1) * MATCHES >= data.count} onClick={() => setPage(page + 1)}>Older</Button>
        </nav>
      )}
    </Card>
  )
}

export const PlayerPage = () => {
  const { username = "" } = useParams()
  usePageTitle(username)
  const p = useRemote(() => fetchPlayer(username), [username])

  if (!p.value) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading the profile">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }
  if ("error" in p.value) {
    const e = p.value.error
    // a JSON 404 is "no such player"; an HTML 404 is the route missing (the feature is off)
    if (e.status === 404 && !e.isHtml) {
      return (
        <EmptyState icon="user" title="Player not found" className="max-w-xl">
          There is no player called <span className="font-mono text-text">{username}</span>.
          <div className="mt-3"><Link to="/leaderboard" className={buttonClass("secondary")}>Open the leaderboard</Link></div>
        </EmptyState>
      )
    }
    return <LoadError error={e} what="Player profiles" onRetry={p.retry} />
  }
  const profile = p.value.data
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Header p={profile} />
      <Stats p={profile} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <History username={profile.username} />
        <Matches username={profile.username} />
      </div>
    </div>
  )
}
