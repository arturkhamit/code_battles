import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import type { ApiError } from "../lib/api"
import { fetchMyRating } from "../lib/ratings"
import type { MyRating } from "../types/rating"
import { useAuthContext } from "./auth-context"
import { MyRatingContext } from "./my-rating-context"

/** My rating for the header, the ranked page and the battle result. A failure only hides it: nothing else depends on it. */
export const MyRatingProvider = ({ children }: { children: ReactNode }) => {
  const { auth } = useAuthContext()
  const authed = auth.status === "authenticated"
  const [state, setState] = useState<{ me: MyRating | null; error: ApiError | null; loading: boolean }>({ me: null, error: null, loading: false })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!authed) return
    let cancelled = false
    fetchMyRating().then((result) => {
      if (cancelled) return
      setState((s) => (result.ok ? { me: result.data, error: null, loading: false } : { me: s.me, error: result.error, loading: false }))
    })
    return () => {
      cancelled = true
    }
  }, [authed, tick])

  const refresh = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    setTick((n) => n + 1)
  }, [])

  const value = useMemo(() => (authed ? { ...state, refresh } : { me: null, error: null, loading: false, refresh }), [authed, state, refresh])
  return <MyRatingContext.Provider value={value}>{children}</MyRatingContext.Provider>
}
