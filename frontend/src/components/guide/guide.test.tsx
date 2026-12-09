import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AuthContext } from "../../hooks/auth-context"
import { useGuide } from "../../hooks/use-guide"
import { hasSeen, markSeen } from "../../lib/onboarding"
import { HowItWorks } from "./HowItWorks"
import { Welcome } from "./Welcome"

const authed = { auth: { status: "authenticated", user: { id: 7, username: "ann", email: "" }, tokens: {} } } as never
const anonymous = { auth: { status: "anonymous" } } as never

const Page = ({ ready = true, onFocusTarget }: { ready?: boolean; onFocusTarget?: boolean }) => {
  const guide = useGuide("ranked", { ready })
  return (
    <div>
      <button data-tour="ranked-rating" autoFocus={onFocusTarget}>
        rating target
      </button>
      <button data-tour="ranked-find">find target</button>
      <HowItWorks guide={guide} />
      {guide.tour}
    </div>
  )
}

const renderPage = (ui: React.ReactNode, value = authed) =>
  render(
    <MemoryRouter initialEntries={["/ranked"]}>
      <AuthContext.Provider value={value}>{ui}</AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  localStorage.clear() // guides are on here (test-setup turns them off for the other tests)
  // jsdom has no layout: every element counts as visible, except the ones a test removes
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(() => [{}] as unknown as DOMRectList)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("tab tour", () => {
  it("does not start before the welcome dialog was seen", async () => {
    renderPage(<Page />)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("starts once the tab is ready, steps with Next and Back, skips a step whose target is missing", async () => {
    markSeen(7, "welcome")
    const user = userEvent.setup()
    const { rerender } = renderPage(<Page ready={false} />)
    expect(screen.queryByRole("dialog")).toBeNull()
    rerender(
      <MemoryRouter initialEntries={["/ranked"]}>
        <AuthContext.Provider value={authed}>
          <Page ready />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    const dialog = await screen.findByRole("dialog")
    // ranked-mode and ranked-recent are not on this page: 5 steps minus 2
    expect(screen.getByText("1/3")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Find a match" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByRole("heading", { name: "How a ranked battle is won" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByRole("heading", { name: "Your rating" })).toBeTruthy()
    expect(screen.getByText("3/3")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Back" }))
    expect(screen.getByRole("heading", { name: "How a ranked battle is won" })).toBeTruthy()
    expect(dialog.getAttribute("aria-modal")).toBe("true")
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy()
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy()
    expect(hasSeen(7, "ranked")).toBe(false)
  })

  it("Done marks the tab seen and it does not come back", async () => {
    markSeen(7, "welcome")
    const user = userEvent.setup()
    renderPage(<Page />)
    await screen.findByRole("dialog")
    for (const name of ["Next", "Next", "Done"]) await user.click(screen.getByRole("button", { name }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "ranked")).toBe(true)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("Skip marks the tab seen", async () => {
    markSeen(7, "welcome")
    const user = userEvent.setup()
    renderPage(<Page />)
    await screen.findByRole("dialog")
    await user.click(screen.getByRole("button", { name: "Skip" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "ranked")).toBe(true)
  })

  it("Esc marks the tab seen and the focus goes back where it was", async () => {
    markSeen(7, "welcome")
    renderPage(<Page onFocusTarget />)
    const opener = screen.getByRole("button", { name: "rating target" })
    expect(document.activeElement).toBe(opener)
    const dialog = await screen.findByRole("dialog")
    expect(dialog.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(dialog, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "ranked")).toBe(true)
    expect(document.activeElement).toBe(opener)
  })

  it("keeps Tab inside the card", async () => {
    markSeen(7, "welcome")
    renderPage(<Page />)
    const dialog = await screen.findByRole("dialog")
    const next = screen.getByRole("button", { name: "Next" })
    expect(document.activeElement).toBe(next)
    fireEvent.keyDown(dialog, { key: "Tab" })
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Skip" }))
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true })
    expect(document.activeElement).toBe(next)
  })

  it("How it works runs the tour again, also when it was seen", async () => {
    markSeen(7, "welcome")
    markSeen(7, "ranked")
    const user = userEvent.setup()
    renderPage(<Page />)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole("dialog")).toBeNull()
    await user.click(screen.getByRole("button", { name: "How it works" }))
    expect(await screen.findByRole("dialog")).toBeTruthy()
  })

  it("gives a signed-out visitor nothing, not even the button", async () => {
    renderPage(<Page />, anonymous)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("button", { name: "How it works" })).toBeNull()
  })

  it("is off with the switch", async () => {
    markSeen(7, "welcome")
    localStorage.setItem("cb:guide:off", "1")
    renderPage(<Page />)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("button", { name: "How it works" })).toBeNull()
  })
})

describe("welcome dialog", () => {
  const renderWelcome = (path: string, value = authed) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={value}>
          <Welcome />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

  it("shows three slides, then closes and is not shown again", async () => {
    const user = userEvent.setup()
    const first = renderWelcome("/training")
    expect(screen.getByRole("dialog", { name: "Welcome to Code Battles" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByRole("heading", { name: "Three ways to play" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Back" }))
    expect(screen.getByRole("heading", { name: "Welcome to Code Battles" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Next" }))
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByRole("heading", { name: "Leaderboard and profile" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Let's go" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "welcome")).toBe(true)
    first.unmount()
    renderWelcome("/ranked")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("Skip counts as seen", async () => {
    const user = userEvent.setup()
    renderWelcome("/training")
    await user.click(screen.getByRole("button", { name: "Skip" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "welcome")).toBe(true)
  })

  it("Esc (the dialog's own close) counts as seen", () => {
    renderWelcome("/training")
    act(() => (screen.getByRole("dialog") as HTMLDialogElement).close())
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "welcome")).toBe(true)
  })

  it.each(["/battle/12", "/join/abc"])("does not interrupt %s", (path) => {
    renderWelcome(path)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(hasSeen(7, "welcome")).toBe(false)
  })

  it("is not for visitors without an account", () => {
    renderWelcome("/ranked", anonymous)
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
