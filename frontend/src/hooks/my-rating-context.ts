import { createContext, useContext } from "react"
import type { ApiError } from "../lib/api"
import type { MyRating } from "../types/rating"

export type MyRatingValue = {
  /** null until loaded, for anonymous visitors and when the rating API is down */
  me: MyRating | null
  error: ApiError | null
  loading: boolean
  refresh: () => void
}

export const MyRatingContext = createContext<MyRatingValue>({ me: null, error: null, loading: false, refresh: () => {} })

export const useMyRating = () => useContext(MyRatingContext)
