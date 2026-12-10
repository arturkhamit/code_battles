import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TaskPickerDialog } from "../components/catalog/TaskPickerDialog"
import type { TaskInfo, TaskListItem } from "../types/task"
import { UnrankedPage } from "./UnrankedPage"

const item = (id: number, name: string): TaskListItem => ({
  id,
  name,
  difficulty_label: "easy",
  cf_rating: 800,
  cf_tags: ["math"],
  source_label: "Codeforces",
  source_slug: "codeforces",
  time_limit_ms: 1000,
  memory_limit_mb: 256,
  public_tests_count: 1,
  excerpt: "Add two numbers.",
})

const info = (id: number): TaskInfo => ({
  id,
  name: `Task ${id}`,
  description: `Statement of task ${id}: print the sum of two numbers.`,
  time_limit: { seconds: 1, nanos: 0 },
  memory_limit_bytes: 268435456,
  public_tests_count: 1,
  public_tests: { input: ["1 2"], output: ["3"] },
} as TaskInfo)

// every API call goes through authFetch: answer by URL
vi.mock("../lib/token-store", () => ({
  authFetch: async (url: string) => {
    const ok = (data: unknown) => ({ ok: true, data })
    if (url.includes("/api/tasks/random")) return ok(item(7, "Seven"))
    const infoMatch = url.match(/\/api\/tasks\/(\d+)\/info/)
    if (infoMatch) return ok(info(Number(infoMatch[1])))
    if (url.includes("/api/tasks/facets")) return ok({ total: 2, difficulties: [], sources: [], tags: [], rating: { min: null, max: null } })
    if (url.includes("/api/tasks/")) return ok({ count: 2, next: null, previous: null, results: [item(7, "Seven"), item(9, "Nine")] })
    if (url.includes("/api/battles/open")) return ok({ count: 0, next: null, previous: null, results: [] })
    return { ok: false, error: { message: `unmocked ${url}`, status: 500, isHtml: false } }
  },
}))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe("Unranked: reading the statement of a chosen task", () => {
  it("opens the statement after Random", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={["/unranked"]}>
        <UnrankedPage />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole("button", { name: /random task/i }))
    await user.click(await screen.findByRole("button", { name: /read statement/i }))
    const dialog = await screen.findByRole("dialog", { name: /choose a task/i })
    expect(await within(dialog).findByText(/Statement of task 7/)).toBeTruthy()
  })

  it("opens the statement after typing a Task ID", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={["/unranked"]}>
        <UnrankedPage />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole("button", { name: /enter task id/i }))
    await user.type(screen.getByLabelText("Task ID"), "9{Enter}")
    await user.click(await screen.findByRole("button", { name: /read statement/i }))
    const dialog = await screen.findByRole("dialog", { name: /choose a task/i })
    expect(await within(dialog).findByText(/Statement of task 9/)).toBeTruthy()
  })
})

describe("Unranked: custom duration", () => {
  it("takes any minutes typed, keeps the field while typing a preset value, and checks the range", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={["/unranked"]}>
        <UnrankedPage />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole("button", { name: /random task/i }))
    await screen.findByRole("button", { name: /read statement/i })
    await user.click(screen.getByRole("radio", { name: "Custom" }))
    const field = screen.getByRole("spinbutton", { name: /custom duration/i })
    await user.clear(field)
    await user.type(field, "60")
    // 60 is also a preset: the field must not vanish under the cursor
    expect(screen.getByRole("spinbutton", { name: /custom duration/i })).toHaveProperty("value", "60")
    await user.clear(field)
    await user.type(field, "200")
    await user.click(screen.getByRole("button", { name: /create battle/i }))
    expect(await screen.findByText(/whole number of minutes from 5 to 120/i)).toBeTruthy()
  })
})

describe("TaskPickerDialog", () => {
  it("previews the task chosen while it was closed (initialId read at mount only was the bug)", async () => {
    const props = { onClose() {}, onPick() {} }
    const wrap = (open: boolean, initialId: number | null) => (
      <MemoryRouter>
        <TaskPickerDialog open={open} initialId={initialId} {...props} />
      </MemoryRouter>
    )
    const { rerender } = render(wrap(false, null))
    rerender(wrap(true, 5))
    expect(await screen.findByText(/Statement of task 5/)).toBeTruthy()
  })
})
