import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { guidesEnabled, guidesVersion, hasSeen, markSeen, subscribeGuides } from "./onboarding"

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe("onboarding storage", () => {
  it("marks a guide seen for one account only", () => {
    expect(hasSeen(1, "ranked")).toBe(false)
    markSeen(1, "ranked")
    expect(hasSeen(1, "ranked")).toBe(true)
    expect(hasSeen(1, "welcome")).toBe(false)
    expect(hasSeen(2, "ranked")).toBe(false)
    expect(JSON.parse(localStorage.getItem("cb:guide:v1:1")!)).toEqual(["ranked"])
  })

  it("keeps earlier marks and does not duplicate", () => {
    markSeen(1, "welcome")
    markSeen(1, "training")
    markSeen(1, "training")
    expect(JSON.parse(localStorage.getItem("cb:guide:v1:1")!)).toEqual(["welcome", "training"])
  })

  it("treats a broken value as nothing seen and repairs it on the next mark", () => {
    localStorage.setItem("cb:guide:v1:1", "{not json")
    expect(hasSeen(1, "welcome")).toBe(false)
    localStorage.setItem("cb:guide:v1:1", '{"a":1}')
    expect(hasSeen(1, "welcome")).toBe(false)
    markSeen(1, "welcome")
    expect(hasSeen(1, "welcome")).toBe(true)
  })

  it("is off with cb:guide:off=1: everything counts as seen", () => {
    localStorage.setItem("cb:guide:off", "1")
    expect(guidesEnabled()).toBe(false)
    expect(hasSeen(1, "welcome")).toBe(true)
    localStorage.setItem("cb:guide:off", "0")
    expect(guidesEnabled()).toBe(true)
  })

  it("shows nothing and does not throw when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    expect(guidesEnabled()).toBe(false)
    expect(hasSeen(1, "welcome")).toBe(true)
    expect(() => markSeen(1, "welcome")).not.toThrow()
  })

  it("survives a write that fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    expect(() => markSeen(1, "ranked")).not.toThrow()
  })

  it("shows nothing when storage reads but takes no write (full)", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    expect(hasSeen(1, "welcome")).toBe(true)
  })

  it("tells subscribers about a mark", () => {
    const fn = vi.fn()
    const off = subscribeGuides(fn)
    const before = guidesVersion()
    markSeen(1, "unranked")
    expect(fn).toHaveBeenCalledTimes(1)
    expect(guidesVersion()).toBe(before + 1)
    off()
  })
})
