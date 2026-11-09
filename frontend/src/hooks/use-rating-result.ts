import { useEffect, useState } from "react"
import { fetchBattleResult } from "../lib/ratings"
import type { RatingChangeRow } from "../types/rating"

export const WS_WAIT_MS = 5000
export const RETRY_MS = 3000
// rated:false can stay for good (a void battle: fewer than 2 players, never started)
const MAX_TRIES = 5

export type RatingOutcome =
  | { state: "waiting" }
  | { state: "ready"; rows: RatingChangeRow[] }
  | { state: "failed" }

/**
 * The new ratings of a finished ranked battle. The WS rating_changes comes first; if it has not come
 * within 5 s, ask the REST result (it says rated:false until the server has counted the battle) and ask again.
 */
export const useRatingResult = (battleId: number, enabled: boolean, wsRows: RatingChangeRow[] | null): RatingOutcome => {
  const [rest, setRest] = useState<RatingChangeRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const haveWs = wsRows !== null

  useEffect(() => {
    if (!enabled || haveWs) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    const ask = async () => {
      const result = await fetchBattleResult(battleId)
      if (cancelled) return
      if (result.ok && result.data.rated) {
        const rows = result.data.players.filter((p): p is RatingChangeRow => p.rating_after !== null && p.rating_before !== null && p.delta !== null)
        return rows.length ? setRest(rows) : setFailed(true)
      }
      // 403/404: nothing to wait for. Otherwise (not counted yet, or a hiccup) try again a few times.
      const gone = !result.ok && [403, 404].includes(result.error.status)
      if (gone || ++tries >= MAX_TRIES) return setFailed(true)
      timer = setTimeout(ask, RETRY_MS)
    }
    timer = setTimeout(ask, WS_WAIT_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [battleId, enabled, haveWs])

  const rows = wsRows ?? rest
  if (rows) return { state: "ready", rows }
  return failed ? { state: "failed" } : { state: "waiting" }
}
