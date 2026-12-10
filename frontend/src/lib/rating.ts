import type { BattleResult } from "../types/battle"
import type { BattleRatingResult, HistoryPoint, LeagueKey, MatchResult, RatingChangeRow } from "../types/rating"

const MINUS = "−"

/** +22, −18, ±0: the sign is always there, colour is only a second signal. */
export const formatDelta = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `${MINUS}${Math.abs(n)}` : "±0")

export const deltaTone = (n: number) => (n > 0 ? "text-win" : n < 0 ? "text-loss" : "text-sub")

/** wins/games as a percentage; computed here so it does not depend on the API sending a fraction or a percent. */
export const winRate = (wins: number, games: number) => (games > 0 ? `${Math.round((wins / games) * 100)}%` : "—")

/** Where each league starts (the API owns the names; Bronze has no floor, 800 is the visual start). */
const LEAGUE_FLOOR: Record<LeagueKey, number> = { bronze: 800, silver: 1100, gold: 1400, platinum: 1700, diamond: 2000, master: 2300 }

/** The ladder as drawn: each league is a stage as wide as its rating span; Master gets a 300-point stretch to draw. */
export const LADDER = (Object.keys(LEAGUE_FLOOR) as LeagueKey[]).map((key, i, keys) => ({
  key,
  label: key[0].toUpperCase() + key.slice(1),
  from: LEAGUE_FLOOR[key],
  to: i + 1 < keys.length ? LEAGUE_FLOOR[keys[i + 1]] : LEAGUE_FLOOR[key] + 300,
}))

/** 0..100 of the way along the whole ladder. */
export const ladderPercent = (rating: number) => {
  const lo = LADDER[0].from
  const hi = LADDER[LADDER.length - 1].to
  return Math.min(100, Math.max(0, ((rating - lo) / (hi - lo)) * 100))
}


export const formatDate = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—"
}

export const resultLabel: Record<MatchResult, string> = { win: "Win", loss: "Loss", draw: "Draw", left: "Left" }

export const ordinal = (n: number) => {
  const r = n % 100
  if (r >= 11 && r <= 13) return `${n}th`
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`
}

export type ChartGeometry = {
  /** polyline points in a 0..100 box */
  line: string
  area: string
  /** the last point, in percent of the box */
  last: { x: number; y: number }
  min: number
  max: number
  from: number
  to: number
  peak: number
}

/** Pure geometry of the rating chart: x is the match number, y the rating on a padded scale. Null without points. */
export const chartGeometry = (points: Pick<HistoryPoint, "rating">[]): ChartGeometry | null => {
  if (points.length === 0) return null
  const ratings = points.map((p) => p.rating)
  const lo = Math.min(...ratings)
  const hi = Math.max(...ratings)
  const pad = Math.max(10, Math.round((hi - lo) * 0.1))
  const min = Math.floor((lo - pad) / 10) * 10
  const max = Math.ceil((hi + pad) / 10) * 10
  const xs = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100)
  const ys = (r: number) => 100 - ((r - min) / (max - min)) * 100
  const coords = ratings.map((r, i) => [xs(i), ys(r)] as const)
  const line = coords.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(" ")
  const [lx, ly] = coords[coords.length - 1]
  return {
    line,
    area: `${line} ${+lx.toFixed(2)},100 ${+coords[0][0].toFixed(2)},100`,
    last: { x: lx, y: ly },
    min,
    max,
    from: ratings[0],
    to: ratings[ratings.length - 1],
    peak: hi,
  }
}

/** The players whose rating was counted (the REST rows are null for the others). */
export const ratedRows = (players: BattleRatingResult["players"]) =>
  players.filter((p): p is RatingChangeRow => p.rating_after !== null && p.rating_before !== null && p.delta !== null)

/**
 * The verdict of a finished battle from GET battles/<id>/result/, for a visitor who missed the WS events.
 * REST has no user ids (winnerId is only "me" or "someone else") and calls a forfeit "solved": a player with outcome "left" gives it away.
 */
export const storedBattleResult = (data: BattleRatingResult, me: { id: number; username: string }): BattleResult => {
  const winner = data.winner?.username ?? null
  const forfeit = winner !== null && data.players.some((p) => p.outcome === "left")
  return {
    winnerId: winner === null ? null : winner === me.username ? me.id : -1,
    winnerName: winner,
    reason: forfeit ? "forfeit" : winner === null ? "time_up" : "solved",
  }
}
