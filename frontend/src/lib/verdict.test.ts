import { describe, expect, it } from "vitest"
import { verdictStatus } from "./verdict"

const base = { status: "failed", is_correct: false, verdict: "wrong_answer", message: "" }

describe("verdictStatus", () => {
  it("carries the test counts for the tests bar", () => {
    const s = verdictStatus({ ...base, passed: 7, total: 10, test_number: 8 })
    expect(s).toMatchObject({ kind: "wrong", tests: { passed: 7, total: 10 } })
  })
  it("has no counts when no test ran (compile error)", () => {
    const s = verdictStatus({ ...base, verdict: "compile_error" })
    expect(s.kind === "wrong" && s.tests).toBeUndefined()
  })
})
