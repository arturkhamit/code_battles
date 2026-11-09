import { useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react"
import { Tour } from "../components/guide/Tour"
import { TOURS, type TourId } from "../components/guide/steps"
import { guidesEnabled, guidesVersion, hasSeen, markSeen, subscribeGuides } from "../lib/onboarding"
import { AuthContext } from "./auth-context"

/**
 * The first-visit tour of a tab. It starts by itself once the page is `ready` (its data is in and
 * the targets are drawn) if the player has seen the welcome dialog but not this tour; `start`
 * runs it again on demand. Render `tour` anywhere in the page. Signed-out visitors get no guide.
 */
export const useGuide = (id: TourId, { ready }: { ready: boolean }) => {
  // the context itself, not useAuthContext: a page rendered without AuthProvider just has no guide
  const auth = useContext(AuthContext)?.auth
  const userId = auth?.status === "authenticated" ? auth.user.id : null
  useSyncExternalStore(subscribeGuides, guidesVersion)
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  const available = userId !== null && guidesEnabled()
  const due = available && ready && !dismissed && !hasSeen(userId, id) && hasSeen(userId, "welcome")

  useEffect(() => {
    if (!due) return
    // a frame later: the targets of the page are in the DOM by then
    const frame = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(frame)
  }, [due])

  const close = useCallback(() => {
    if (userId !== null) markSeen(userId, id)
    setOpen(false)
    setDismissed(true)
  }, [userId, id])

  return {
    /** show the "How it works" button */
    available,
    ready,
    start: () => setOpen(true),
    tour: open ? <Tour steps={TOURS[id]} onClose={close} /> : null,
  }
}

export type Guide = ReturnType<typeof useGuide>
