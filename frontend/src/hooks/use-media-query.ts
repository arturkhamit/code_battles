import { useSyncExternalStore } from "react"

/** Whether a CSS media query matches now, and re-renders when that changes. */
export const useMediaQuery = (query: string) =>
  useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", notify)
      return () => mql.removeEventListener("change", notify)
    },
    () => window.matchMedia(query).matches,
  )
