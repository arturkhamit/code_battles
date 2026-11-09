export type QueueMode = "duel" | "ffa"

export type QueueStatus = {
  status: "idle" | "searching" | "matched" | "timeout"
  mode?: QueueMode
  waited_seconds?: number
  /** the allowed rating difference now (it widens while waiting) */
  window?: number
  rating?: number
  queue_size?: number
  battle_id?: number
  opponents?: { username: string; rating: number }[]
  expires_in?: number
}
