import { describe, expect, it } from "vitest"
import { chartGeometry, formatDelta, leagueProgress, ordinal, winRate } from "./rating"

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
