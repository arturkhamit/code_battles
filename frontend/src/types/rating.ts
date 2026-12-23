export type LeagueKey = "bronze" | "silver" | "gold" | "platinum" | "diamond" | "master"
export type League = { key: LeagueKey; label: string }

export type PlayerStats = {
  username: string
  rating: number
  league: League
  rank: number | null
  games: number
  wins: number
  draws: number
  losses: number
  win_rate: number
  peak_rating: number
  provisional: boolean
}

/** GET players/<username>/ */
export type PlayerProfile = PlayerStats & {
  avatar?: string | null
  member_since?: string | null
  next_league: { key: LeagueKey; label: string; at: number } | null
  recent_form: ("W" | "L" | "D")[]
}

/** GET me/: the profile plus the queue and the battle the player is in */
export type MyRating = PlayerProfile & {
  queue?: { status: string; mode?: string } | null
  active_battle_id?: number | null
}

export type LeaderboardRow = PlayerStats & { rank: number }

export type LeaderboardPage = {
  count: number
  next: string | null
  previous: string | null
  me: { rank: number | null; rating: number; games: number } | null
  results: LeaderboardRow[]
}

export type HistoryPoint = { battle_id: number | null; at: string; rating: number; delta: number }

export type MatchResult = "win" | "loss" | "draw" | "left"

export type MatchRow = {
  battle_id: number
  finished_at: string
  type: string
  ranked: boolean
  task: { id: number; name: string | null; difficulty_label: string } | null
  result: MatchResult
  place: number | null
  players_count: number
  opponents: { username: string }[]
  rating_delta: number | null
  rating_after: number | null
}

/** One player of a finished ranked battle: a row of GET battles/<id>/result/ and of the WS rating_changes */
export type RatingChangeRow = {
  user_id?: number // the WS rows have it, the REST rows do not
  username: string
  place: number
  outcome: string
  rating_before: number
  rating_after: number
  delta: number
  provisional?: boolean | null
}

/** GET battles/<id>/result/ */
export type BattleRatingResult = {
  battle_id: number
  task_id?: number | null
  ranked: boolean
  type: string
  status: string
  reason: string | null
  winner: { username: string } | null
  rated: boolean
  // rating fields are null for a player whose rating was not counted
  players: (Omit<RatingChangeRow, "rating_before" | "rating_after" | "delta"> & {
    rating_before: number | null
    rating_after: number | null
    delta: number | null
  })[]
}
