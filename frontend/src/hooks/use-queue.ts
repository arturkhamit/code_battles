import { useCallback, useEffect, useRef, useState } from "react"
import type { ApiError } from "../lib/api"
import { joinQueue, leaveQueue, pollQueue } from "../lib/matchmaking"
import { isUnavailable } from "../lib/ratings"
import type { QueueMode, QueueStatus } from "../types/matchmaking"

export const POLL_MS = 2000
const MAX_POLL_FAILURES = 3

export type QueuePhase = "idle" | "joining" | "searching" | "timeout" | "error"

const bodyField = (e: ApiError, key: string): unknown =>
  e.body && typeof e.body === "object" ? (e.body as Record<string, unknown>)[key] : undefined

/** What a 409 of POST queue says: already_in_battle (with the battle) or cooldown (with the wait). */
export type QueueError = { message: string; battleId?: number; /** the matchmaking API is off (404/5xx) */ unavailable?: boolean }

export const describeJoinError = (e: ApiError): QueueError => {
  const code = bodyField(e, "code")
  const battleId = Number(bodyField(e, "battle_id")) || undefined
  if (code === "already_in_battle") return { message: "You are already in a battle.", battleId }
  if (code === "cooldown") {
    const wait = Number(bodyField(e, "retry_after")) || e.retryAfter
    return { message: wait ? `You can search again in ${wait} s.` : "You can search again in a moment." }
  }
  return isUnavailable(e) ? { message: "Matchmaking is not available right now.", unavailable: true } : { message: e.message }
}

/**
 * The matchmaking ticket of this page: join, poll every 2 s (the poll keeps the ticket alive and
 * lets the server form a match), hand over a found match, cancel on request and when the page goes away.
 */
export const useMatchmakingQueue = (onMatched: (battleId: number) => void) => {
  const [phase, setPhase] = useState<QueuePhase>("idle")
  const [status, setStatus] = useState<QueueStatus | null>(null)
  const [error, setError] = useState<QueueError | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const searching = useRef(false)
  const failures = useRef(0)
  const gone = useRef(false) // the page was left: answers still on their way start nothing
  const onMatchedRef = useRef(onMatched)
  const pollRef = useRef<() => void>(() => {})
  useEffect(() => {
    onMatchedRef.current = onMatched
  })

  const stop = useCallback(() => {
    searching.current = false
    clearTimeout(timer.current)
  }, [])

  const apply = useCallback(
    (s: QueueStatus) => {
      if (s.status === "matched" && typeof s.battle_id === "number") {
        stop()
        setStatus(s)
        onMatchedRef.current(s.battle_id)
      } else if (s.status === "searching") {
        setStatus(s)
        setPhase("searching")
        return true
      } else {
        // timeout, or idle: the server dropped the ticket
        stop()
        setStatus(s)
        setPhase(s.status === "timeout" ? "timeout" : "idle")
      }
      return false
    },
    [stop],
  )

  const poll = useCallback(async () => {
    const result = await pollQueue()
    if (!searching.current) return // cancelled while the answer was on its way
    let delay = POLL_MS
    if (result.ok) {
      failures.current = 0
      if (!apply(result.data)) return
    } else if (++failures.current >= MAX_POLL_FAILURES) {
      stop()
      setError(describeJoinError(result.error))
      setPhase("error")
      return
    } else if (result.error.retryAfter) {
      delay = Math.max(delay, result.error.retryAfter * 1000)
    }
    timer.current = setTimeout(() => pollRef.current(), delay)
  }, [apply, stop])
  useEffect(() => {
    pollRef.current = poll
  })

  const begin = useCallback(() => {
    searching.current = true
    failures.current = 0
    clearTimeout(timer.current)
    timer.current = setTimeout(() => pollRef.current(), POLL_MS)
  }, [])

  const join = useCallback(
    async (mode: QueueMode) => {
      setError(null)
      setPhase("joining")
      const result = await joinQueue(mode)
      if (gone.current) {
        if (result.ok) void leaveQueue()
        return
      }
      if (!result.ok) {
        setError(describeJoinError(result.error))
        setPhase("error")
        return
      }
      if (apply(result.data)) begin()
    },
    [apply, begin],
  )

  /** Resume a ticket that is already there (the page was reloaded while searching). */
  const resume = useCallback(async () => {
    const result = await pollQueue()
    if (gone.current) return // the ticket expires by itself without polls
    if (result.ok && result.data.status === "searching" && apply(result.data)) begin()
  }, [apply, begin])

  const cancel = useCallback(async () => {
    stop()
    const result = await leaveQueue()
    if (!result.ok) {
      const matched = result.error.status === 409 && bodyField(result.error, "status") === "matched"
      const id = Number(bodyField(result.error, "battle_id"))
      // the match was formed a moment before the cancel: go to it
      if (matched && id) return onMatchedRef.current(id)
      setError({ message: result.error.message })
      setPhase("error")
      return
    }
    setStatus(null)
    setPhase("idle")
  }, [stop])

  // leaving the page ends the search (the ticket would also expire in 20 s without polls)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      if (searching.current) void leaveQueue()
      stop()
    }
  }, [stop])

  const reset = useCallback(() => {
    setError(null)
    setStatus(null)
    setPhase("idle")
  }, [])

  return { phase, status, error, join, cancel, resume, reset }
}
