import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { LoadingButton } from "./LoadingButton"

describe("LoadingButton", () => {
  it("runs once while pending, then says it worked", async () => {
    const user = userEvent.setup()
    let finish = () => {}
    const action = vi.fn(() => new Promise<void>((r) => (finish = r)))
    render(<LoadingButton onAction={action} pendingLabel="Rolling…" successLabel="Rolled">Random task</LoadingButton>)
    await user.click(screen.getByRole("button", { name: "Random task" }))
    await user.click(screen.getByRole("button", { name: "Rolling…" }))
    expect(action).toHaveBeenCalledTimes(1)
    finish()
    expect(await screen.findByRole("button", { name: "Rolled" })).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe("Rolled")
  })

  it("shows the error face when the action throws", async () => {
    const user = userEvent.setup()
    render(<LoadingButton onAction={() => Promise.reject(new Error("no"))}>Random task</LoadingButton>)
    await user.click(screen.getByRole("button", { name: "Random task" }))
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy()
  })
})
