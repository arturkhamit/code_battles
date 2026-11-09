// Which first-visit guides a player has seen, kept in localStorage per account.
//
// Switch for e2e tests: localStorage["cb:guide:off"] = "1" turns every guide off (the welcome
// dialog, the tab tours and the "How it works" buttons). Set it before the page loads.
//
// Storage that cannot be read (blocked, private mode) also means "no guides": a guide that cannot
// remember it was shown would come back on every page.

export type GuideId = "welcome" | "ranked" | "unranked" | "leaderboard" | "training"

const OFF_KEY = "cb:guide:off"
const seenKey = (userId: number) => `cb:guide:v1:${userId}`

const listeners = new Set<() => void>()
let version = 0

/** For useSyncExternalStore: a mark in this tab re-renders whoever asks "seen?". */
export const subscribeGuides = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const guidesVersion = () => version

/** null: storage is unusable. A broken value counts as "nothing seen yet". */
const readSeen = (userId: number): string[] | null => {
  let raw: string | null
  try {
    raw = localStorage.getItem(seenKey(userId))
  } catch {
    return null
  }
  try {
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []
  } catch {
    return []
  }
}

export const guidesEnabled = () => {
  try {
    return localStorage.getItem(OFF_KEY) !== "1"
  } catch {
    return false
  }
}

// Full storage (quota) reads fine but takes no mark: the guide would come back on every load.
const writable = () => {
  try {
    localStorage.setItem("cb:guide:probe", "1")
    localStorage.removeItem("cb:guide:probe")
    return true
  } catch {
    return false
  }
}

/** True also when guides are off or storage is unusable: "do not show it". */
export const hasSeen = (userId: number, id: GuideId) => {
  if (!guidesEnabled()) return true
  const seen = readSeen(userId)
  return seen === null || seen.includes(id) || !writable() // probed only when it would show
}

export const markSeen = (userId: number, id: GuideId) => {
  const seen = readSeen(userId)
  if (seen && !seen.includes(id)) {
    try {
      localStorage.setItem(seenKey(userId), JSON.stringify([...seen, id]))
    } catch {
      // full or blocked: the guide comes back next visit, nothing breaks
    }
  }
  version++
  listeners.forEach((fn) => fn())
}
