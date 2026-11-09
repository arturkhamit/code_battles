import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { RatingChart } from "./RatingChart"

afterEach(cleanup)
const pt = (rating: number, delta = 0) => ({ battle_id: 1, at: "2026-11-01T10:00:00Z", rating, delta })

describe("RatingChart", () => {
  it("says so when there are no rated games", () => {
    render(<RatingChart points={[]} />)
    expect(screen.getByText("No rated games yet")).toBeTruthy()
    expect(screen.queryByRole("img")).toBeNull()
  })
  it("describes a single point without a line", () => {
    const { container } = render(<RatingChart points={[pt(1200)]} />)
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Rating chart: 1200, no rated games yet.")
    expect(container.querySelector("polyline")).toBeNull()
  })
  it("sums up the trend for screen readers and offers the same data as a table", () => {
    render(<RatingChart points={[pt(1200), pt(1222, 22), pt(1205, -17)]} />)
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Rating chart: from 1200 to 1205 over 2 games, highest 1222.")
    expect(screen.getByRole("table", { hidden: true })).toBeTruthy()
    expect(screen.getByText("−17")).toBeTruthy()
  })
})
