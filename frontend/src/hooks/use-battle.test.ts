import { describe, expect, it } from "vitest"
import { reducer } from "./use-battle"

type State = Parameters<typeof reducer>[0]

describe("battle reducer: a dropped connection", () => {
  const running = { submitStatus: { kind: "running" }, phase: "active" } as unknown as State
  it("frees Submit when the socket that waits for the verdict is gone", () => {
    expect(reducer(running, { type: "DROPPED" }).submitStatus.kind).toBe("error")
    expect(reducer(running, { type: "CLOSED", code: 1011, message: "x" }).submitStatus.kind).toBe("error")
  })
  it("keeps a verdict that already came", () => {
    const accepted = { submitStatus: { kind: "accepted", message: "Accepted" } } as unknown as State
    expect(reducer(accepted, { type: "DROPPED" }).submitStatus).toEqual({ kind: "accepted", message: "Accepted" })
  })
})

describe("battle reducer: the win message", () => {
  it("keeps the accepted verdict's tests bar", () => {
    const accepted = { submitStatus: { kind: "accepted", message: "Accepted", tests: { passed: 101, total: 101 } } } as unknown as State
    const won = reducer(accepted, { type: "SUBMIT", status: { kind: "accepted", message: "You won!" } })
    expect(won.submitStatus).toEqual({ kind: "accepted", message: "You won!", tests: { passed: 101, total: 101 } })
  })

  it("does not borrow counts from a wrong answer", () => {
    const wrong = { submitStatus: { kind: "wrong", message: "Wrong answer", tests: { passed: 0, total: 101 } } } as unknown as State
    const won = reducer(wrong, { type: "SUBMIT", status: { kind: "accepted", message: "You won: your opponent left." } })
    expect(won.submitStatus).toEqual({ kind: "accepted", message: "You won: your opponent left." })
  })
})
