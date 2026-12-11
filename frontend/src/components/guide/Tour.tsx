import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { Button } from "../ui/Button"
import type { TourStep } from "./steps"
import { Words } from "../ui/Words"

/** The first visible element marked data-tour="id" (a page may mark its phone and desktop variants). */
const findTarget = (id?: string) =>
  id ? ([...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].find((el) => el.getClientRects().length > 0) ?? null) : null

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max)
const GAP = 12
const EDGE = 8
const PAD = 6

/**
 * Steps shown one by one over the page: the target is cut out of a dimmed overlay, the card sits
 * next to it (at the bottom of the screen on phones). The page under it is inert (modal dialog).
 */
export const Tour = ({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) => {
  // the targets are on the page now: a step without one is dropped
  const [list] = useState(() => steps.filter((s) => !s.target || s.keep || findTarget(s.target)))
  const [index, setIndex] = useState(0)
  const step = list[index]
  const uid = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const holeRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const last = index === list.length - 1

  useEffect(() => {
    if (list.length === 0) onClose()
  }, [list, onClose])

  // modal while open; the focus goes back to where it was. A layout effect, so the card has its
  // size when the first step is placed (a closed dialog has none)
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || list.length === 0) return
    const before = document.activeElement as HTMLElement | null
    if (!dialog.open) dialog.showModal()
    return () => {
      dialog.close() // first: while the modal is open the page is inert and ignores focus()
      before?.focus?.()
    }
  }, [list])

  // Next has the focus on every step: Back and Skip come and go, and Enter keeps paging
  useEffect(() => {
    cardRef.current?.querySelector<HTMLElement>("[data-primary]")?.focus()
  }, [index, list])

  useLayoutEffect(() => {
    if (!step) return
    const target = findTarget(step.target)
    const hole = holeRef.current
    const card = cardRef.current
    if (!hole || !card) return

    let room = 0 // wide: extra page height under a target at the end of the page, so it can scroll up to its place
    const place = () => {
      const vw = document.documentElement.clientWidth
      const vh = window.innerHeight
      const h = card.offsetHeight
      const r = target?.getBoundingClientRect()
      const phone = !window.matchMedia("(min-width: 640px)").matches
      // a sticky or fixed target (the pinned row of the leaderboard) sits at the bottom: the sheet goes on top then
      const onTop = phone && r !== undefined && r.top > vh / 2 && ["sticky", "fixed"].includes(getComputedStyle(target!).position)
      // the card: a sheet on phones (CSS), next to the target on wider screens
      let top = (vh - h) / 2
      let left = (vw - card.offsetWidth) / 2
      let over = false // the card lies on the target (a target as tall as the screen)
      if (phone) {
        card.style.left = ""
        card.style.top = onTop ? "env(safe-area-inset-top)" : ""
        card.style.bottom = onTop ? "auto" : ""
        // the page gets room under the sheet so a target at the end of it can scroll clear
        document.body.style.paddingBottom = onTop ? "" : `${h}px`
      } else {
        document.body.style.paddingBottom = room ? `${room}px` : ""
        if (r) {
          const below = r.bottom + PAD + GAP
          const above = r.top - PAD - GAP - h
          over = below + h > vh - EDGE && above < EDGE
          top = below + h <= vh - EDGE ? below : above >= EDGE ? above : vh - h - EDGE
          left = clamp(r.left, EDGE, vw - card.offsetWidth - EDGE)
          const beside = r.left - PAD - GAP - card.offsetWidth
          if (over && beside >= EDGE) {
            // no room above or below a tall target, but there is at its left: nothing is covered
            over = false
            top = clamp(r.bottom - h, EDGE, vh - h - EDGE)
            left = beside
          }
        }
        card.style.top = `${Math.max(EDGE, top)}px`
        card.style.left = `${left}px`
        card.style.bottom = "auto"
      }
      hole.toggleAttribute("data-target", Boolean(r))
      // no target: a hole of no size, the whole page is dimmed
      const box = r ? { top: r.top - PAD, left: r.left - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD } : { top: vh / 2, left: vw / 2, width: 0, height: 0 }
      if (r && (phone ? r.height + 2 * PAD > vh - h - 2 * EDGE : over)) {
        // taller than the room beside the card: only the part in view is cut out
        const min = phone && onTop ? h + EDGE : EDGE
        const max = phone ? (onTop ? vh - EDGE : vh - h - EDGE) : Math.max(EDGE, top) - GAP
        const clipTop = Math.max(box.top, min)
        box.height = Math.max(0, Math.min(box.top + box.height, max) - clipTop)
        box.top = clipTop
      }
      // concentric corners: the target's own radius plus the gap around it
      const radius = r && target ? (parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0) + PAD : 8
      Object.assign(hole.style, { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: `${radius}px` })
    }

    place() // the card's height is known: the page can make room before the scroll
    if (target) {
      const vh = window.innerHeight
      const h = target.getBoundingClientRect().height
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const wide = window.matchMedia("(min-width: 640px)").matches
      // Wide: the target and the card below it are centered as one block when they fit; otherwise
      // the target goes to the top (its top part stays in view, the card may cover the rest).
      // Phone: the card is a sheet at the bottom: the target is centered above it when it fits there,
      // otherwise centered on the screen (or at the top if tall).
      const ch = card.offsetHeight
      const block = h + 2 * PAD + GAP + ch
      const above = vh - ch - h - 2 * (PAD + EDGE) // room left above the sheet
      const margin = wide ? (block + 2 * EDGE <= vh ? (vh - block) / 2 + PAD : EDGE + PAD) : above >= 0 ? (vh - ch - h) / 2 : h > vh * 0.6 ? 0 : (vh - h) / 2
      if (wide) {
        document.body.style.paddingBottom = ""
        const below = document.documentElement.scrollHeight - window.scrollY - target.getBoundingClientRect().bottom
        room = Math.max(0, Math.ceil(vh - margin - h - below))
        document.body.style.paddingBottom = room ? `${room}px` : ""
      }
      const before = target.style.scrollMarginTop
      target.style.scrollMarginTop = `${margin}px` // scrollIntoView keeps this much room above the target
      target.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" })
      target.style.scrollMarginTop = before
    }
    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    document.addEventListener("animationend", place) // a card that was still coming in is at its place now
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place)
    observer?.observe(document.body)
    observer?.observe(card)
    if (target) observer?.observe(target)
    return () => {
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", place, true)
      document.removeEventListener("animationend", place)
      observer?.disconnect()
    }
  }, [step])

  useEffect(() => () => void (document.body.style.paddingBottom = ""), [])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault()
      onClose()
    } else if (e.key === "Tab") {
      // Tab stays on the card's buttons
      const items = [...(cardRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])]
      const first = items[0]
      const end = items[items.length - 1]
      if (!first || !end) return
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        end.focus()
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="tour fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-text"
      aria-modal="true"
      aria-labelledby={`${uid}-title`}
      aria-describedby={`${uid}-body`}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {step && (
        <>
          <div ref={holeRef} className="tour-hole" aria-hidden="true" />
          <div
            ref={cardRef}
            className="tour-card fixed inset-x-0 bottom-0 flex flex-col gap-4 rounded-t-xl border border-card-border bg-sub-alt p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg shadow-black/40 sm:inset-x-auto sm:bottom-auto sm:w-96 sm:rounded-xl sm:p-5"
          >
            <div aria-live="polite" className="flex flex-col gap-1.5">
              <h2 id={`${uid}-title`} className="text-lg font-semibold text-text">
                <Words key={index}>{step.title}</Words>
              </h2>
              <p id={`${uid}-body`} className="text-sm text-sub">
                <Words key={index}>{step.body}</Words>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="num mr-auto text-xs text-sub" aria-label={`Step ${index + 1} of ${list.length}`}>
                {index + 1}/{list.length}
              </span>
              {!last && (
                <Button variant="ghost" onClick={onClose}>
                  Skip
                </Button>
              )}
              {index > 0 && <Button onClick={() => setIndex(index - 1)}>Back</Button>}
              <Button variant="primary" data-primary onClick={() => (last ? onClose() : setIndex(index + 1))}>
                {last ? "Done" : "Next"}
              </Button>
            </div>
          </div>
        </>
      )}
    </dialog>
  )
}
