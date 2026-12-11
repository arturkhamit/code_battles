import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { Select } from "./Select"

const options = ["All", "Gold", "Silver", "Steel"].map((label) => ({ value: label === "All" ? "" : label.toLowerCase(), label }))
const Demo = ({ onChange }: { onChange: (v: string) => void }) => {
  const [value, setValue] = useState("")
  return (
    <>
      <label htmlFor="s">League</label>
      <Select id="s" options={options} value={value} onChange={(v) => { setValue(v); onChange(v) }} />
      <button>Other</button>
    </>
  )
}

let touch = false
beforeEach(() => {
  // not in jsdom
  HTMLElement.prototype.showPopover = vi.fn()
  HTMLElement.prototype.hidePopover = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal("matchMedia", () => ({ matches: touch, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  touch = false
})

const field = () => screen.getByRole("combobox", { name: "League" })
const expanded = () => field().getAttribute("aria-expanded")

it("opens and picks with the mouse", async () => {
  const onChange = vi.fn()
  render(<Demo onChange={onChange} />)
  await userEvent.click(field())
  expect(expanded()).toBe("true")
  await userEvent.click(screen.getByRole("option", { name: "Silver", hidden: true }))
  expect(onChange.mock.calls).toEqual([["silver"]])
  expect(expanded()).toBe("false")
  expect(field().textContent).toBe("Silver")
})

it("works from the keyboard", async () => {
  const onChange = vi.fn()
  render(<Demo onChange={onChange} />)
  await userEvent.tab()
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}")
  expect(onChange).toHaveBeenLastCalledWith("gold")
  await userEvent.keyboard(" ss{Enter}") // the second word with this letter
  expect(onChange).toHaveBeenLastCalledWith("steel")
  await userEvent.keyboard(" {Home}{Escape}")
  expect(expanded()).toBe("false")
  expect(onChange).toHaveBeenCalledTimes(2)
})

it("closes when the focus leaves", async () => {
  render(<Demo onChange={() => {}} />)
  await userEvent.click(field())
  await userEvent.click(screen.getByText("Other"))
  expect(expanded()).toBe("false")
})

it("is the system select on a touch screen", () => {
  touch = true
  render(<Demo onChange={() => {}} />)
  expect(field().tagName).toBe("SELECT")
})
