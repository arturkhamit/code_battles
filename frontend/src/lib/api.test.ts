import { afterEach, describe, expect, it, vi } from "vitest"
import { safeFetch } from "./api"

const answer = (status: number, body: string, type: string, headers: Record<string, string> = {}) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status, headers: { "content-type": type, ...headers } })))

afterEach(() => vi.unstubAllGlobals())

describe("safeFetch 429", () => {
  it("takes the wait from Retry-After", async () => {
    answer(429, '{"detail":"Request was throttled. Expected available in 42 seconds."}', "application/json", { "retry-after": "40.2" })
    const r = await safeFetch("/x")
    expect(r).toMatchObject({ ok: false, error: { status: 429, message: "Too many requests, try again in 41 s.", retryAfter: 41 } })
  })

  it("falls back to the DRF detail", async () => {
    answer(429, '{"detail":"Request was throttled. Expected available in 42 seconds."}', "application/json")
    const r = await safeFetch("/x")
    expect(r).toMatchObject({ ok: false, error: { message: "Too many requests, try again in 42 s." } })
  })

  it("reads retry_after of FastAPI", async () => {
    answer(429, '{"detail":"Slow down","code":"rate_limited","retry_after":7}', "application/json")
    const r = await safeFetch("/x")
    expect(r).toMatchObject({ ok: false, error: { message: "Too many requests, try again in 7 s." } })
  })

  it("has a text for an HTML 429 without a wait", async () => {
    answer(429, "<html><title>429 Too Many Requests</title></html>", "text/html")
    const r = await safeFetch("/x")
    expect(r).toMatchObject({ ok: false, error: { status: 429, isHtml: false, message: "Too many requests, try again in a moment." } })
  })

  it("leaves other errors alone", async () => {
    answer(400, '{"detail":"Bad"}', "application/json")
    expect(await safeFetch("/x")).toMatchObject({ ok: false, error: { status: 400, message: "Bad" } })
  })
})
