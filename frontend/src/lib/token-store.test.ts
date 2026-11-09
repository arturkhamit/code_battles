import { afterEach, describe, expect, it, vi } from "vitest"
import { tokenStore } from "./token-store"

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe("tokenStore", () => {
  it("keeps the tokens in localStorage", () => {
    tokenStore.set("a", "r", "bob")
    expect([tokenStore.getAccess(), tokenStore.getRefresh(), tokenStore.getUsername()]).toEqual(["a", "r", "bob"])
    tokenStore.clear()
    expect(tokenStore.getAccess()).toBeNull()
  })

  it("keeps the session in memory when the storage throws", () => {
    const boom = () => {
      throw new DOMException("denied", "SecurityError")
    }
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(boom)
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(boom)
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(boom)
    tokenStore.set("a", "r", "bob")
    expect([tokenStore.getAccess(), tokenStore.getRefresh(), tokenStore.getUsername()]).toEqual(["a", "r", "bob"])
    tokenStore.clear()
    expect(tokenStore.getAccess()).toBeNull()
  })

  it("a token kept in memory beats the stale one in a full storage", () => {
    tokenStore.set("old-a", "old-r", "bob")
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    tokenStore.setAccess("new-a")
    tokenStore.setRefresh("new-r")
    expect([tokenStore.getAccess(), tokenStore.getRefresh()]).toEqual(["new-a", "new-r"])
    vi.restoreAllMocks()
    tokenStore.clear()
  })

  it("does not throw when the storage does: nobody is signed in", () => {
    const boom = () => {
      throw new DOMException("denied", "SecurityError")
    }
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(boom)
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(boom)
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(boom)
    expect(tokenStore.getAccess()).toBeNull()
    expect(tokenStore.getRefresh()).toBeNull()
    expect(tokenStore.getUsername()).toBeNull()
    expect(() => {
      tokenStore.set("a", "r", "bob")
      tokenStore.setAccess("a")
      tokenStore.setRefresh("r")
      tokenStore.clear()
    }).not.toThrow()
  })
})
