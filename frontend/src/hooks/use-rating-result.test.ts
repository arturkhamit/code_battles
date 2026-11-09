import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { RatingChangeRow } from "../types/rating"
import { RETRY_MS, useRatingResult, WS_WAIT_MS } from "./use-rating-result"

const api = vi.hoisted(() => ({ fetchBattleResult: vi.fn() }))
vi.mock("../lib/ratings", () => api)

const row = (username: string, before: number, after: number): RatingChangeRow => ({ username, place: 1, outcome: "win", rating_before: before, rating_after: after, delta: after - before })
const result = (rated: boolean, players = [row("a", 1480, 1502)]) => ({ ok: true as const, data: { battle_id: 1, ranked: true, type: "1v1", status: "finished", reason: "solved", winner: null, rated, players } })

beforeEach(() => {
  vi.useFakeTimers()
  api.fetchBattleResult.mockReset()
})
afterEach(() => vi.useRealTimers())
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("rating result of a finished ranked battle", () => {
  it("does nothing until the battle is finished", async () => {
    const { result } = renderHook(() => useRatingResult(1, false, null))
    await wait(60_000)
    expect(api.fetchBattleResult).not.toHaveBeenCalled()
    expect(result.current.state).toBe("waiting")
  })

  it("uses the WS rows and never asks REST", async () => {
    const rows = [row("a", 1480, 1502)]
    const { result } = renderHook(() => useRatingResult(1, true, rows))
    await wait(60_000)
    expect(result.current).toEqual({ state: "ready", rows })
    expect(api.fetchBattleResult).not.toHaveBeenCalled()
  })

  it("asks REST after 5 s without rating_changes", async () => {
    api.fetchBattleResult.mockResolvedValue(result(true))
    const { result: r } = renderHook(() => useRatingResult(1, true, null))
    await wait(WS_WAIT_MS - 1)
    expect(api.fetchBattleResult).not.toHaveBeenCalled()
    await wait(1)
    expect(api.fetchBattleResult).toHaveBeenCalledTimes(1)
    expect(r.current.state).toBe("ready")
  })

  it("a late WS answer beats the pending REST wait", async () => {
    const { result: r, rerender } = renderHook(({ ws }) => useRatingResult(1, true, ws), { initialProps: { ws: null as RatingChangeRow[] | null } })
    await wait(2000)
    rerender({ ws: [row("a", 1, 2)] })
    await wait(60_000)
    expect(api.fetchBattleResult).not.toHaveBeenCalled()
    expect(r.current.state).toBe("ready")
  })

  it("repeats while rated is false, then settles on the answer", async () => {
    api.fetchBattleResult.mockResolvedValueOnce(result(false)).mockResolvedValueOnce(result(false)).mockResolvedValue(result(true))
    const { result: r } = renderHook(() => useRatingResult(1, true, null))
    await wait(WS_WAIT_MS + RETRY_MS * 2)
    expect(api.fetchBattleResult).toHaveBeenCalledTimes(3)
    expect(r.current.state).toBe("ready")
  })

  it("gives up after 5 tries of rated:false (a void battle)", async () => {
    api.fetchBattleResult.mockResolvedValue(result(false))
    const { result: r } = renderHook(() => useRatingResult(1, true, null))
    await wait(WS_WAIT_MS + RETRY_MS * 10)
    expect(api.fetchBattleResult).toHaveBeenCalledTimes(5)
    expect(r.current.state).toBe("failed")
  })

  it("stops at once on 403/404", async () => {
    api.fetchBattleResult.mockResolvedValue({ ok: false, error: { status: 403, message: "no", isHtml: false } })
    const { result: r } = renderHook(() => useRatingResult(1, true, null))
    await wait(WS_WAIT_MS + RETRY_MS * 5)
    expect(api.fetchBattleResult).toHaveBeenCalledTimes(1)
    expect(r.current.state).toBe("failed")
  })
})
