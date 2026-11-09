import { describe, expect, it } from "vitest"
import type { BattleRatingResult } from "../types/rating"
import { chartGeometry, formatDelta, leagueProgress, ordinal, ratedRows, storedBattleResult, winRate } from "./rating"

describe("formatDelta", () => {
  it("always carries a sign", () => {
    expect(formatDelta(22)).toBe("+22")
    expect(formatDelta(-18)).toBe("−18")
    expect(formatDelta(0)).toBe("±0")
  })
})

describe("winRate / ordinal / leagueProgress", () => {
  it("computes the percentage itself and survives zero games", () => {
    expect(winRate(3, 4)).toBe("75%")
    expect(winRate(0, 0)).toBe("—")
  })
  it("names places", () => {
    expect([1, 2, 3, 4, 11, 12, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "21st"])
  })
  it("measures the way to the next league within 0..1", () => {
    expect(leagueProgress(1250, "silver", 1400)).toBeCloseTo(0.5)
    expect(leagueProgress(1000, "silver", 1400)).toBe(0)
    expect(leagueProgress(1500, "silver", 1400)).toBe(1)
  })
})

describe("chartGeometry", () => {
  it("has nothing to draw without points", () => {
    expect(chartGeometry([])).toBeNull()
  })
  it("puts a single point in the middle and keeps a non-empty scale", () => {
    const g = chartGeometry([{ rating: 1200 }])!
    expect(g.last.x).toBe(50)
    expect(g.max).toBeGreaterThan(g.min)
    expect(g.last.y).toBeGreaterThan(0)
    expect(g.last.y).toBeLessThan(100)
  })
  it("draws a rising rating from bottom-left to top-right", () => {
    const g = chartGeometry([{ rating: 1200 }, { rating: 1230 }, { rating: 1300 }])!
    expect(g.from).toBe(1200)
    expect(g.to).toBe(1300)
    expect(g.peak).toBe(1300)
    const ys = g.line.split(" ").map((p) => Number(p.split(",")[1]))
    expect(ys[0]).toBeGreaterThan(ys[1])
    expect(ys[1]).toBeGreaterThan(ys[2])
    expect(g.last.x).toBe(100)
  })
  it("does not divide by zero when the rating never moved", () => {
    const g = chartGeometry([{ rating: 1200 }, { rating: 1200 }])!
    expect(g.line).not.toMatch(/NaN|Infinity/)
  })
})

describe("storedBattleResult", () => {
  const me = { id: 7, username: "ann" }
  const player = (username: string, outcome: string, rated = true) => ({
    username, place: 1, outcome,
    rating_before: rated ? 1200 : null, rating_after: rated ? 1210 : null, delta: rated ? 10 : null,
  })
  const data = (winner: string | null, players: BattleRatingResult["players"]) =>
    ({ battle_id: 1, ranked: true, type: "1v1", status: "finished", reason: winner ? "solved" : "time_up", winner: winner ? { username: winner } : null, rated: true, players }) as BattleRatingResult

  it("knows my win and a solved battle", () => {
    expect(storedBattleResult(data("ann", [player("ann", "win"), player("bob", "loss")]), me)).toEqual({ winnerId: 7, winnerName: "ann", reason: "solved" })
  })
  it("never takes someone else's win for mine", () => {
    const r = storedBattleResult(data("bob", [player("ann", "loss"), player("bob", "win")]), me)
    expect(r.winnerId).not.toBe(7)
    expect(r.winnerName).toBe("bob")
  })
  it("reads a forfeit from the player who left", () => {
    expect(storedBattleResult(data("bob", [player("ann", "left"), player("bob", "win")]), me).reason).toBe("forfeit")
  })
  it("is a time_up draw without a winner", () => {
    expect(storedBattleResult(data(null, [player("ann", "draw"), player("bob", "draw")]), me)).toEqual({ winnerId: null, winnerName: null, reason: "time_up" })
  })
  it("keeps only the counted rows", () => {
    expect(ratedRows([player("ann", "win"), player("bob", "loss", false)]).map((p) => p.username)).toEqual(["ann"])
  })
})
