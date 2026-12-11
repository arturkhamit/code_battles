import { act, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { TaskPickerDialog } from "./TaskPickerDialog"

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})))
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const picker = (open: boolean) => (
  <MemoryRouter>
    <TaskPickerDialog open={open} initialId={null} onClose={() => {}} onPick={() => {}} />
  </MemoryRouter>
)
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

it("has its content when opened long after the page loaded, and keeps it until the closing animation ends", () => {
  const { rerender } = render(picker(false))
  wait(5000)
  rerender(picker(true))
  expect(screen.getByRole("heading", { name: "Choose a task" })).toBeTruthy()
  wait(5000)
  expect(screen.getByRole("heading", { name: "Choose a task" })).toBeTruthy()

  rerender(picker(false))
  wait(200)
  expect(screen.getByText("Choose a task")).toBeTruthy()
  wait(1000)
  expect(screen.queryByText("Choose a task")).toBeNull()
})
