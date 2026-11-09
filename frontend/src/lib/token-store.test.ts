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
