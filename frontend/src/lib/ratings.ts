import { CONFIG } from "../config"
import type { ApiError } from "./api"
import { safeFetch } from "./api"
import { authFetch, tokenStore } from "./token-store"
import type { Page } from "../types/battle"
import type {
  BattleRatingResult,
  HistoryPoint,
  LeaderboardPage,
  MatchRow,
  MyRating,
  PlayerProfile,
} from "../types/rating"

const base = `${CONFIG.DJANGO_URL}/api/ratings`

/** Leaderboard and profiles are public: a signed-in visitor sends the token anyway, a stale one falls back to anonymous. */
const publicFetch = async <T>(url: string) => {
  if (tokenStore.getAccess()) {
    const result = await authFetch<T>(url)
    if (result.ok || result.error.status !== 401) return result
  }
  return safeFetch<T>(url)
}

export const fetchLeaderboard = (p: { limit: number; offset: number; league?: string; q?: string }) => {
  const query = new URLSearchParams({ limit: String(p.limit), offset: String(p.offset) })
  if (p.league) query.set("league", p.league)
  if (p.q) query.set("q", p.q)
  return publicFetch<LeaderboardPage>(`${base}/leaderboard/?${query}`)
}

export const fetchMyRating = () => authFetch<MyRating>(`${base}/me/`)

const player = (username: string) => `${base}/players/${encodeURIComponent(username)}`

export const fetchPlayer = (username: string) => publicFetch<PlayerProfile>(`${player(username)}/`)

export const fetchHistory = (username: string, limit = 100) =>
  publicFetch<{ points: HistoryPoint[] }>(`${player(username)}/history/?limit=${limit}`)

export const fetchMatches = (username: string, limit: number, offset = 0, ranked?: boolean) => {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (ranked !== undefined) query.set("ranked", String(ranked))
  return publicFetch<Page<MatchRow>>(`${player(username)}/matches/?${query}`)
}

export const fetchBattleResult = (battleId: number) =>
  authFetch<BattleRatingResult>(`${base}/battles/${battleId}/result/`)

/** The feature is not there (the backend rolled back, or the route is not served): not the user's mistake. A missing player is handled by the page itself. */
export const isUnavailable = (e: ApiError) => e.status >= 500 || e.status === 404
