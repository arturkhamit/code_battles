import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it } from "vitest"
import type { MatchRow } from "../../types/rating"
import { MatchList } from "./MatchList"

const match = (battle_id: number, ranked: boolean) =>
  ({ battle_id, ranked, result: "win", task: null, opponents: [], players_count: 2, place: 1, rating_delta: null, rating_after: null, finished_at: "2026-01-01T00:00:00Z" }) as unknown as MatchRow
const show = (own: boolean) =>
  render(<MemoryRouter><MatchList matches={[match(1, true), match(2, false)]} own={own} /></MemoryRouter>)

afterEach(cleanup)

describe("MatchList battle links", () => {
  it("opens my own battles with their result", () => {
    show(true)
    expect(screen.getByRole("link", { name: "Battle 1" }).getAttribute("href")).toBe("/battle/1")
    expect(screen.getByRole("link", { name: "Battle 2" }).getAttribute("href")).toBe("/battle/2")
  })
  it("gives no link to a ranked battle of someone else (closed to spectators)", () => {
    show(false)
    expect(screen.queryByRole("link", { name: "Battle 1" })).toBeNull()
    expect(screen.getByRole("link", { name: "Battle 2" }).getAttribute("href")).toBe("/battle/2?role=spectator")
  })
})
