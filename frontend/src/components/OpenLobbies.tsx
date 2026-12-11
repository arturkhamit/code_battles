import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { fetchOpenBattles, rememberBattle } from "../lib/battles"
import { buttonClass, turn } from "../lib/ui"
import type { ApiErrorState, OpenBattle } from "../types/battle"
import { FloatingCard } from "./layout/FloatingCard"
import { Badge } from "./ui/Badge"
import { Button } from "./ui/Button"
import { DifficultyBadge } from "./ui/DifficultyBadge"
import { EmptyState } from "./ui/EmptyState"
import { ErrorState } from "./ui/ErrorState"
import { Skeleton } from "./ui/Skeleton"
import { Icon } from "./ui/Icon"

const LOBBY_PAGE = 10
const REFRESH_MS = 12_000

export const OpenLobbies = () => {
  const [offset, setOffset] = useState(0)
  const [tick, setTick] = useState(0)
  const [fetching, setFetching] = useState(false)
  const [page, setPage] = useState<{ offset: number; count: number; results: OpenBattle[] } | null>(null)
  const [error, setError] = useState<ApiErrorState | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchOpenBattles(LOBBY_PAGE, offset).then((result) => {
      if (cancelled) return
      setFetching(false)
      if (result.ok) {
        setPage({ offset, ...result.data })
        setError(null)
      } else {
        setError(result.error)
      }
    })
    return () => {
      cancelled = true
    }
  }, [offset, tick])

  // lobbies fill and start while the page is open: poll, but not in a background tab
  useEffect(() => {
    const refresh = () => !document.hidden && setTick((n) => n + 1)
    const timer = setInterval(refresh, REFRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])

  const remember = (b: OpenBattle) => rememberBattle(b.id, { task: b.task.id, type: b.type })

  return (
    <FloatingCard
      order={2}
      title="Open lobbies"
      aside={
        <Button
          size="sm"
          variant="ghost"
          icon="refresh"
          loading={fetching}
          onClick={() => {
            setFetching(true)
            setTick((n) => n + 1)
          }}
          aria-label="Refresh open lobbies"
        >
          Refresh
        </Button>
      }
    >
      {error && <ErrorState message={error.message} onRetry={() => setTick((n) => n + 1)} className="mb-3" />}
      {!page && !error && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading lobbies">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
      )}
      {page?.results.length === 0 && (
        <EmptyState title="No open lobbies right now.">
          Create a battle and share its link.
        </EmptyState>
      )}
      <ul className="flex flex-col gap-2">
        {page?.results.map((b, i) => (
          <li key={b.id} style={turn(i)} className="block-in flex flex-col gap-1.5 rounded-lg bg-surface-2 p-3" data-testid="lobby">
            <div className="flex items-start justify-between gap-2">
              <span className="line-clamp-2 min-w-0 text-sm font-medium break-words text-text">
                {b.task.name ?? `Task ${b.task.id}`}
              </span>
              <DifficultyBadge label={b.task.difficulty_label} />
            </div>
            <div className="num flex min-w-0 gap-1 text-xs text-sub">
              <span className="shrink-0">
                #{b.id} · {b.type === "1v1" ? "1v1" : "Group"} · {b.duration} min ·
              </span>
              <span className="min-w-0 truncate" title={b.creator_username}>by {b.creator_username}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="num inline-flex items-center gap-1 text-xs text-sub">
                <Icon name="users" className="h-3.5 w-3.5" />
                {b.players_count}/{b.max_participants} players
              </span>
              <span className="flex gap-1.5">
                <Link to={`/battle/${b.id}?role=spectator`} onClick={() => remember(b)} className={buttonClass("ghost", "sm")}>
                  <Icon name="eye" className="h-3.5 w-3.5" />
                  Watch
                </Link>
                {b.players_count >= b.max_participants ? (
                  <Badge>Full</Badge>
                ) : (
                  <Link to={`/battle/${b.id}?role=player`} onClick={() => remember(b)} className={buttonClass("primary", "sm")}>
                    <Icon name="play" className="h-3.5 w-3.5" />
                    Play
                  </Link>
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {page && page.count > LOBBY_PAGE && (
        <nav className="mt-3 flex items-center justify-between text-xs text-sub" aria-label="Lobby pages">
          <Button size="sm" variant="ghost" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - LOBBY_PAGE))}>
            Previous
          </Button>
          <span className="num">
            {offset + 1}–{Math.min(offset + LOBBY_PAGE, page.count)} of {page.count}
          </span>
          <Button size="sm" variant="ghost" disabled={offset + LOBBY_PAGE >= page.count} onClick={() => setOffset((o) => o + LOBBY_PAGE)}>
            Next
          </Button>
        </nav>
      )}
    </FloatingCard>
  )
}
