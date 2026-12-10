import { describe, expect, it } from "vitest"
import { reducer } from "./use-battle"

type State = Parameters<typeof reducer>[0]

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
