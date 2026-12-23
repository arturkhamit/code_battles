import { useCallback, useEffect, useReducer, useState } from "react"
import { CONFIG } from "../config"
import {
  CLOSE_MESSAGES,
  describeWsError,
  getKnownBattle,
  rememberBattle,
  resolveInvite,
} from "../lib/battles"
import { ratedRows, storedBattleResult } from "../lib/rating"
import { fetchBattleResult } from "../lib/ratings"
import { authFetch } from "../lib/token-store"
import { failedScore, verdictStatus } from "../lib/verdict"
import type {
  BattleFacts,
  BattlePhase,
  BattleResult,
  BattleState,
  Language,
  LogEntry,
  SubmitStatus,
} from "../types/battle"
import type { RatingChangeRow } from "../types/rating"
import type { TaskInfo } from "../types/task"
import type { WsServerEvent } from "../types/ws"
import { useTimer } from "./use-timer"
import { useWebSocket, type WsCloseInfo, type WsTarget } from "./use-websocket"

const MAX_LOGS = 500

/** The verdict goes to the socket that sent the code: with that socket gone, Submit must not wait for it. */
const unjudged = (status: SubmitStatus): SubmitStatus =>
  status.kind === "running" ? { kind: "error", message: "The connection dropped before the verdict came. If it does not show up, submit again." } : status

type Action =
  | { type: "LOG"; entry: LogEntry }
  | { type: "JOINED"; isSpectator: boolean; isCreator: boolean; count: number; facts: BattleFacts; ranked: boolean; finished: boolean }
  // GET battles/<id>/result/ for a visitor who came after the end: result is null while the battle is not finished
  | { type: "STORED"; ranked: boolean; result: BattleResult | null; rows: RatingChangeRow[] | null }
  | { type: "RATINGS"; rows: RatingChangeRow[] }
  | { type: "CANCELLED"; reason: string }
  | { type: "OPPONENT"; left: string | null }
  | { type: "FINISHED"; result: BattleResult }
  | { type: "PARTICIPANTS"; count: number }
  | { type: "TASK"; taskId: number }
  | { type: "PHASE"; phase: BattlePhase }
  | { type: "SUBMIT"; status: SubmitStatus }
  | { type: "WS_ERROR"; message: string }
  | { type: "DROPPED" }
  | { type: "CLOSED"; code: number; message: string }
  | { type: "CLEAR_ERROR" }

export const reducer = (state: BattleState, action: Action): BattleState => {
  switch (action.type) {
    case "LOG":
      return { ...state, logs: [...state.logs, action.entry].slice(-MAX_LOGS) }
    case "JOINED":
      return {
        ...state,
        isSpectator: action.isSpectator,
        isCreator: action.isCreator,
        participantsCount: action.count,
        facts: action.facts,
        ranked: action.ranked,
        phase: state.phase === "connecting" ? (action.finished ? "finished" : "lobby") : state.phase,
      }
    case "FINISHED":
      return { ...state, phase: "finished", result: action.result }
    case "STORED":
      return {
        ...state,
        ranked: action.ranked,
        ratingChanges: action.rows,
        ...(action.result && { phase: "finished" as const, result: action.result, closed: null }),
      }
    case "RATINGS":
      return { ...state, ratingChanges: action.rows }
    case "OPPONENT":
      return { ...state, opponentLeft: action.left }
    case "CANCELLED":
      return { ...state, cancelled: { reason: action.reason } }
    case "PARTICIPANTS":
      return { ...state, participantsCount: action.count }
    case "TASK":
      return { ...state, taskId: action.taskId }
    case "PHASE":
      return { ...state, phase: action.phase }
    case "SUBMIT": {
      // "You won!" replaces the accepted verdict: keep its tests bar
      const prev = state.submitStatus
      if (action.status.kind === "accepted" && !action.status.tests && prev?.kind === "accepted" && prev.tests) {
        return { ...state, submitStatus: { ...action.status, tests: prev.tests } }
      }
      return { ...state, submitStatus: action.status }
    }
    case "WS_ERROR":
      return {
        ...state,
        error: { message: action.message },
        // the error answers the submission in flight
        submitStatus:
          state.submitStatus.kind === "running"
            ? { kind: "error", message: action.message }
            : state.submitStatus,
      }
    case "DROPPED":
      return { ...state, submitStatus: unjudged(state.submitStatus) }
    case "CLOSED":
      return {
        ...state,
        submitStatus: unjudged(state.submitStatus),
        closed: { code: action.code, message: action.message },
        phase: state.phase === "finished" ? "finished" : "closed",
      }
    case "CLEAR_ERROR":
      return { ...state, error: null }
    default:
      return state
  }
}

const initState = (battleId: number): BattleState => ({
  phase: "connecting",
  taskId: getKnownBattle(battleId).task ?? null,
  participantsCount: null,
  isSpectator: false,
  isCreator: false,
  submitStatus: { kind: "none" },
  logs: [],
  error: null,
  closed: null,
  facts: null,
  result: null,
  ranked: false,
  cancelled: null,
  opponentLeft: null,
  ratingChanges: null,
})

/** One battle, from mount to unmount: BattlePage remounts it (key) for another battle or role. */
export const useBattle = (target: WsTarget, userId: number, username: string) => {
  const { battleId, role } = target
  const [state, dispatch] = useReducer(reducer, battleId, initState)
  const [taskInfo, setTaskInfo] = useState<TaskInfo | null>(null)
  const timer = useTimer()
  const { start: startTimer, stop: stopTimer } = timer

  const addLog = useCallback((message: string, level: LogEntry["level"] = "info") => {
    dispatch({
      type: "LOG",
      entry: { timestamp: new Date().toLocaleTimeString(), message, level },
    })
  }, [])

  const handleEvent = useCallback(
    (event: WsServerEvent) => {
      switch (event.event) {
        case "role_assigned": {
          const { role, is_creator, players_count, task_id, type } = event.data
          const spectating = role === "spectator"
          dispatch({
            type: "JOINED",
            isSpectator: spectating,
            isCreator: is_creator,
            ranked: event.data.ranked === true,
            finished: event.data.battle_status === "finished",
            count: players_count,
            facts: {
              type,
              maxParticipants: event.data.max_participants,
              creatorName: event.data.creator_username ?? null,
              durationMinutes: event.data.duration ?? null,
              inviteCode: event.data.invite_code ?? null,
            },
          })
          if (typeof task_id === "number") {
            dispatch({ type: "TASK", taskId: task_id })
            rememberBattle(battleId, { task: task_id, type })
          }
          addLog(spectating ? "You joined as a spectator (watch only)." : "You joined as a player.", "system")
          break
        }
        case "lobby_update": {
          dispatch({ type: "PARTICIPANTS", count: event.data.participants_count })
          if (typeof event.data.task_id === "number") {
            dispatch({ type: "TASK", taskId: event.data.task_id })
            rememberBattle(battleId, { task: event.data.task_id })
          }
          break
        }
        case "battle_started": {
          dispatch({ type: "PHASE", phase: "active" })
          if (typeof event.data.task_id === "number") {
            dispatch({ type: "TASK", taskId: event.data.task_id })
            rememberBattle(battleId, { task: event.data.task_id })
          }
          startTimer(event.data.remaining_seconds)
          addLog("Battle is running. Good luck!", "success")
          break
        }
        case "battle_finished": {
          stopTimer()
          const { winner_id, winner_username, reason } = event.data
          dispatch({ type: "FINISHED", result: { winnerId: winner_id, winnerName: winner_username, reason } })
          let message: string
          if (winner_id === null) {
            message = reason === "time_up" ? "Time is up: a draw." : "Battle finished: a draw."
          } else if (winner_id === userId) {
            message = reason === "forfeit" ? "You won: your opponent left." : "You won!"
          } else {
            message = `Winner: ${winner_username ?? `user ${winner_id}`}`
          }
          addLog(`Battle finished. ${message}`, winner_id === userId ? "success" : "system")
          dispatch({
            type: "SUBMIT",
            status: winner_id === userId ? { kind: "accepted", message } : { kind: "error", message },
          })
          break
        }
        case "rating_changes": {
          if (event.data.rated) dispatch({ type: "RATINGS", rows: event.data.players })
          break
        }
        case "match_cancelled": {
          dispatch({ type: "CANCELLED", reason: event.data.reason })
          addLog("The match was cancelled: an opponent did not show up. Your rating did not change.", "system")
          break
        }
        case "execution_result": {
          const status = verdictStatus(event.data)
          dispatch({ type: "SUBMIT", status })
          if (status.kind === "accepted") addLog("All tests passed!", "success")
          else if (status.kind === "wrong") {
            const score = status.tests && event.data.verdict !== "compile_error" ? ` (${status.tests.passed} of ${status.tests.total} tests passed)` : ""
            addLog(`Your submission: ${status.message}${score}.`, "error")
          }
          break
        }
        case "submission_failed": {
          // my own is already in the log, with the test it failed on
          const { user_id, username, verdict, passed, total } = event.data
          if (user_id !== userId) addLog(`${username}'s code failed: ${failedScore(verdict, passed, total)}.`, "system")
          break
        }
        case "opponent_running_code": {
          if (event.data.user_id !== userId) {
            addLog(`Opponent ${event.data.username} is running code...`, "system")
          }
          break
        }
        case "user_joined": {
          if (event.data.user_id !== userId) {
            dispatch({ type: "OPPONENT", left: null })
            addLog(`${event.data.username} joined as ${event.data.role}.`, "system")
          }
          break
        }
        case "user_left": {
          if (event.data.user_id !== userId) {
            dispatch({ type: "OPPONENT", left: event.data.username })
            addLog(`${event.data.username} left.`, "info")
          }
          break
        }
        case "chat_message": {
          addLog(`${event.data.username}: ${event.data.message}`, "chat")
          break
        }
        case "error": {
          const message = describeWsError(event.data.code, event.data.message, event.data.retry_after)
          dispatch({ type: "WS_ERROR", message })
          addLog(message, "error")
          break
        }
        default:
          console.debug("Ignoring unknown WS event", event)
      }
    },
    [addLog, startTimer, stopTimer, userId, battleId],
  )

  const handleClose = useCallback(
    ({ code, retryIn }: WsCloseInfo) => {
      if (retryIn !== null) {
        dispatch({ type: "DROPPED" })
        addLog(`Connection lost. Reconnecting in ${Math.round(retryIn / 1000)} s...`, "error")
        return
      }
      stopTimer()
      const message =
        CLOSE_MESSAGES[code] ??
        (code === 1011
          ? "The game service is unavailable. Reload the page later."
          : "Disconnected from the battle. Reload the page to reconnect.")
      dispatch({ type: "CLOSED", code, message })
      // a player refused with 4409 may only be late for a finished battle: the lookup below logs it if not
      if (!(code === 4409 && role !== "spectator")) addLog(message, "error")
    },
    [addLog, stopTimer, role],
  )

  const { connect, disconnect, send } = useWebSocket({ onEvent: handleEvent, onClose: handleClose })
  const { invite } = target

  useEffect(() => {
    connect({ battleId, role, invite })
    return disconnect
  }, [connect, disconnect, battleId, role, invite])

  // Only a head start: role_assigned names the task anyway, the invite code just knows it sooner.
  useEffect(() => {
    if (!invite || getKnownBattle(battleId).task) return
    let cancelled = false
    resolveInvite(invite).then((result) => {
      if (cancelled || !result.ok || result.data.id !== battleId) return
      dispatch({ type: "TASK", taskId: result.data.task.id })
      rememberBattle(battleId, { task: result.data.task.id, type: result.data.type })
    })
    return () => {
      cancelled = true
    }
  }, [battleId, invite])

  useEffect(() => {
    if (state.taskId === null) return
    let cancelled = false
    authFetch<TaskInfo>(`${CONFIG.FASTAPI_URL}/api/tasks/${state.taskId}/info`).then((result) => {
      if (cancelled) return
      if (result.ok) setTaskInfo(result.data)
      else addLog(`Failed to load the task: ${result.error.message}`, "error")
    })
    return () => {
      cancelled = true
    }
  }, [state.taskId, addLog])

  // A battle that is over when we come (reload, a forfeit): the WS has no events for it, REST has the result.
  const [lookedUp, setLookedUp] = useState(false)
  const refusal = state.closed?.code === 4409 && role !== "spectator" ? state.closed.message : null
  const needLookup =
    !state.result && !state.cancelled && (state.phase === "finished" || refusal !== null)
  useEffect(() => {
    if (!needLookup) return
    let cancelled = false
    fetchBattleResult(battleId).then((result) => {
      if (cancelled) return
      if (result.ok) {
        const finished = result.data.status === "finished"
        if (typeof result.data.task_id === "number") dispatch({ type: "TASK", taskId: result.data.task_id })
        dispatch({
          type: "STORED",
          ranked: result.data.ranked,
          result: finished ? storedBattleResult(result.data, { id: userId, username }) : null,
          rows: result.data.rated ? ratedRows(result.data.players) : null,
        })
        if (!finished && refusal) addLog(refusal, "error")
      } else if (refusal) addLog(refusal, "error")
      setLookedUp(true) // 403/404/hiccup: nothing to show, the page keeps its message
    })
    return () => {
      cancelled = true
    }
  }, [needLookup, refusal, battleId, userId, username, addLog])

  const handleStart = useCallback(() => {
    if (send({ action: "start_battle_request" })) {
      addLog("Asking the server to start the battle...", "system")
    } else {
      addLog("Not connected to the battle.", "error")
    }
  }, [send, addLog])

  const handleSubmit = useCallback(
    (code: string, language: Language) => {
      if (send({ action: "submit_code", language, code })) {
        dispatch({ type: "SUBMIT", status: { kind: "running" } })
        addLog("Code submitted...", "system")
      } else {
        dispatch({ type: "SUBMIT", status: { kind: "error", message: "Not connected: code not sent." } })
      }
    },
    [send, addLog],
  )

  const handleChat = useCallback(
    (message: string) => {
      const trimmed = message.trim()
      if (trimmed && !send({ action: "send_chat", message: trimmed })) {
        addLog("Not connected: message not sent.", "error")
      }
    },
    [send, addLog],
  )

  const clearError = useCallback(() => dispatch({ type: "CLEAR_ERROR" }), [])

  return { state, taskInfo, timer, lookingUp: needLookup && !lookedUp, handleStart, handleSubmit, handleChat, clearError }
}
