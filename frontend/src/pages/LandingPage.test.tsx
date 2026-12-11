import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it } from "vitest"
import { DUEL } from "../lib/landing"
import { LandingPage } from "./LandingPage"

describe("landing demo duel", () => {
  it("shows real outputs: the sample passes every public test, the opponent's fails exactly the one it claims", () => {
    for (const t of DUEL.publicTests) expect(DUEL.answer(t.input)).toBe(t.expected)
    const failed = DUEL.publicTests.map((t, i) => (DUEL.rivalAnswer(t.input) === t.expected ? null : i + 1)).filter(Boolean)
    expect(failed).toEqual([DUEL.rival.failsOn])
  })

  it("Submit plays the duel to the end", async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><LandingPage /></MemoryRouter>)
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("codebattles")
    await user.click(screen.getByRole("button", { name: "Submit" }))
    expect(await screen.findByText("You won!", {}, { timeout: 4000 })).toBeTruthy()
    expect(screen.getAllByRole("progressbar", { name: "Tests passed" }).map((b) => b.getAttribute("aria-valuetext"))).toContain(`${DUEL.tests} of ${DUEL.tests} tests passed`)
    expect(screen.getByText(`Wrong answer on test ${DUEL.rival.failsOn}`)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Submit again" })).toBeTruthy()
  })
})
