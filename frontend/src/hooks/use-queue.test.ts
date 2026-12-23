import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { QueueStatus } from "../types/matchmaking"
import { describeJoinError, POLL_MS, useMatchmakingQueue } from "./use-queue"

const mm = vi.hoisted(() => ({ joinQueue: vi.fn(), pollQueue: vi.fn(), leaveQueue: vi.fn() }))
vi.mock("../lib/matchmaking", () => mm)

const ok = (data: QueueStatus) => ({ ok: true as const, data })
const searching = (waited = 0): QueueStatus => ({ status: "searching", mode: "duel", waited_seconds: waited, queue_size: 1 })
const err = (status: number, body?: unknown, message = "boom") => ({ ok: false as const, error: { status, message, isHtml: false, body } })

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(mm).forEach((f) => f.mockReset())
  mm.leaveQueue.mockResolvedValue(ok({ status: "idle" }))
})
afterEach(() => vi.useRealTimers())

const tick = (ms = POLL_MS) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("matchmaking queue", () => {
  it("polls every 2 s and goes to the battle when matched, without cancelling the ticket", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    mm.pollQueue.mockResolvedValueOnce(ok(searching(2))).mockResolvedValueOnce(ok({ status: "matched", battle_id: 77 }))
    const onMatched = vi.fn()
    const { result, unmount } = renderHook(() => useMatchmakingQueue(onMatched))

    await act(() => result.current.join("duel"))
    expect(result.current.phase).toBe("searching")
    expect(mm.pollQueue).not.toHaveBeenCalled()
    await tick()
    expect(mm.pollQueue).toHaveBeenCalledTimes(1)
    expect(result.current.status?.waited_seconds).toBe(2)
    await tick()
    expect(onMatched).toHaveBeenCalledWith(77)
    await tick(10_000)
    expect(mm.pollQueue).toHaveBeenCalledTimes(2) // polling stopped with the match
    unmount()
    expect(mm.leaveQueue).not.toHaveBeenCalled()
  })

  it("cancel sends DELETE and stops polling", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    mm.pollQueue.mockResolvedValue(ok(searching()))
    const { result } = renderHook(() => useMatchmakingQueue(vi.fn()))
    await act(() => result.current.join("ffa"))
    await act(() => result.current.cancel())
    expect(mm.leaveQueue).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe("idle")
    await tick(10_000)
    expect(mm.pollQueue).not.toHaveBeenCalled()
  })

  it("a cancel that finds the match already formed goes to it", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    mm.leaveQueue.mockResolvedValue(err(409, { status: "matched", battle_id: 12 }))
    const onMatched = vi.fn()
    const { result } = renderHook(() => useMatchmakingQueue(onMatched))
    await act(() => result.current.join("duel"))
    await act(() => result.current.cancel())
    expect(onMatched).toHaveBeenCalledWith(12)
  })

  it("leaving the page while searching cancels the ticket", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    const { result, unmount } = renderHook(() => useMatchmakingQueue(vi.fn()))
    await act(() => result.current.join("duel"))
    unmount()
    expect(mm.leaveQueue).toHaveBeenCalledTimes(1)
  })

  it("leaving the page before the join is answered cancels the ticket and polls nothing", async () => {
    let answer!: (r: ReturnType<typeof ok>) => void
    mm.joinQueue.mockReturnValue(new Promise((r) => (answer = r)))
    const onMatched = vi.fn()
    const { result, unmount } = renderHook(() => useMatchmakingQueue(onMatched))
    act(() => void result.current.join("duel"))
    unmount()
    await act(async () => answer(ok(searching())))
    await tick(10_000)
    expect(mm.leaveQueue).toHaveBeenCalledTimes(1)
    expect(mm.pollQueue).not.toHaveBeenCalled()
    expect(onMatched).not.toHaveBeenCalled()
  })

  it("timeout ends the search with its own phase", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    mm.pollQueue.mockResolvedValue(ok({ status: "timeout" }))
    const { result, unmount } = renderHook(() => useMatchmakingQueue(vi.fn()))
    await act(() => result.current.join("duel"))
    await tick()
    expect(result.current.phase).toBe("timeout")
    await tick(10_000)
    expect(mm.pollQueue).toHaveBeenCalledTimes(1)
    unmount()
    expect(mm.leaveQueue).not.toHaveBeenCalled()
  })

  it("gives up after three failed polls", async () => {
    mm.joinQueue.mockResolvedValue(ok(searching()))
    mm.pollQueue.mockResolvedValue(err(0, undefined, "Can't reach the server."))
    const { result } = renderHook(() => useMatchmakingQueue(vi.fn()))
    await act(() => result.current.join("duel"))
    await tick(POLL_MS * 4)
    expect(result.current.phase).toBe("error")
    expect(mm.pollQueue).toHaveBeenCalledTimes(3)
  })

  it("resumes a ticket that survived a reload, but ignores a stale match", async () => {
    mm.pollQueue.mockResolvedValueOnce(ok(searching(30)))
    const onMatched = vi.fn()
    const first = renderHook(() => useMatchmakingQueue(onMatched))
    await act(() => first.result.current.resume())
    expect(first.result.current.phase).toBe("searching")
    first.unmount()

    mm.pollQueue.mockReset()
    mm.pollQueue.mockResolvedValue(ok({ status: "matched", battle_id: 5 }))
    const second = renderHook(() => useMatchmakingQueue(onMatched))
    await act(() => second.result.current.resume())
    expect(onMatched).not.toHaveBeenCalled()
    expect(second.result.current.phase).toBe("idle")
  })
})

describe("describeJoinError", () => {
  it("reads the codes of the 409s", () => {
    const e = (status: number, body: unknown) => ({ status, message: "x", isHtml: false, body })
    expect(describeJoinError(e(409, { code: "already_in_battle", battle_id: 9 }))).toMatchObject({ battleId: 9 })
    expect(describeJoinError(e(409, { code: "cooldown", retry_after: 40 })).message).toContain("40 s")
    expect(describeJoinError(e(404, undefined)).unavailable).toBe(true)
    expect(describeJoinError(e(400, { mode: ["bad"] })).message).toBe("x")
  })
})
