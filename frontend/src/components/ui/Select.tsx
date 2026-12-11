import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { useMediaQuery } from "../../hooks/use-media-query"
import { inputClass } from "../../lib/ui"
import { Icon } from "./Icon"

type SelectProps = {
  /** the field's label points here (htmlFor) */
  id: string
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  size?: "md" | "sm"
}

const EDGE = 8

/**
 * A field that grows into its list and back (after starc007's 21st.dev Morph Select). The surface is a popover that
 * lies exactly on the field and follows it; it grows up when there is no room below. The focus stays on the field, as
 * in a native select. Touch screens get the system's own picker.
 */
export const Select = ({ id, options, value, onChange, size = "md" }: SelectProps) => {
  const touch = useMediaQuery("(pointer: coarse)")
  const listId = useId()
  const fieldRef = useRef<HTMLButtonElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const frame = useRef(0)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const selected = Math.max(0, options.findIndex((o) => o.value === value))
  const label = options[selected]?.label

  /** Keeps the surface on the field, frame by frame while it is seen: a filter panel may unfold or a list reload around it. */
  function follow() {
    const surface = surfaceRef.current
    const list = listRef.current
    const r = fieldRef.current?.getBoundingClientRect()
    if (!surface || !list || !r) return
    const vh = document.documentElement.clientHeight
    if (!("closing" in surface.dataset)) {
      const above = r.top - EDGE
      const below = vh - r.bottom - EDGE
      const height = list.scrollHeight + 1 // and its divider
      const up = height > below && above > below
      const room = Math.min(height, up ? above : below)
      surface.toggleAttribute("data-up", up)
      list.style.maxHeight = `${room}px`
      surface.style.setProperty("--open", `${r.height + room}px`)
      surface.style.setProperty("--field", `${r.height}px`)
    }
    const up = "up" in surface.dataset
    Object.assign(surface.style, { left: `${r.left}px`, width: `${r.width}px`, top: up ? "auto" : `${r.top}px`, bottom: up ? `${vh - r.bottom}px` : "auto" })
    frame.current = requestAnimationFrame(follow)
  }

  const show = () => {
    const surface = surfaceRef.current
    if (!surface) return
    delete surface.dataset.closing
    surface.showPopover()
    cancelAnimationFrame(frame.current)
    follow()
    fieldRef.current?.focus() // Safari does not focus a clicked button
    setActive(selected)
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    const surface = surfaceRef.current
    if (!surface || !open) return
    surface.dataset.closing = ""
    // no animation (reduced motion): hidden at once
    void Promise.allSettled((surface.getAnimations?.() ?? []).map((a) => a.finished)).then(() => {
      if (!surface.isConnected || !("closing" in surface.dataset)) return
      surface.hidePopover()
      cancelAnimationFrame(frame.current)
    })
  }

  const pick = (i: number) => {
    close()
    const option = options[i]
    if (option && option.value !== value) onChange(option.value)
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  // scrolling the page or resizing the window folds the list
  useEffect(() => {
    if (!open) return
    const onMove = (e: Event) => {
      if (!(e.target instanceof Node && surfaceRef.current?.contains(e.target))) fieldRef.current?.blur()
    }
    window.addEventListener("scroll", onMove, true)
    window.addEventListener("resize", onMove)
    return () => {
      window.removeEventListener("scroll", onMove, true)
      window.removeEventListener("resize", onMove)
    }
  }, [open])

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" })
  }, [open, active])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const last = options.length - 1
    const moves: Record<string, number> = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    if (e.key in moves) setActive(moves[e.key])
    else if (e.key === "Enter" || e.key === " ") pick(active)
    else if (e.key === "Escape") {
      e.stopPropagation() // a dialog around the field stays open
      close()
    } else if (e.key.length === 1) {
      // a letter goes to the next option that starts with it
      const next = [...options.keys()].map((i) => (active + 1 + i) % options.length).find((i) => options[i].label.toLowerCase().startsWith(e.key.toLowerCase()))
      if (next !== undefined) setActive(next)
    } else return
    e.preventDefault()
  }

  const small = size === "sm"
  const box = `${inputClass} ${small ? "min-h-8 rounded-md py-0 pr-7 pl-2.5 text-xs pointer-coarse:min-h-10" : "pr-9"}`
  const chevron = `pointer-events-none absolute top-1/2 -translate-y-1/2 text-sub ${small ? "right-2 h-3.5 w-3.5" : "right-3 h-4 w-4"}`

  if (touch)
    return (
      <div className="relative">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${box} cursor-pointer appearance-none [&>option]:bg-input-bg [&>option]:text-text`}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" className={chevron} />
      </div>
    )

  return (
    <div className="relative">
      {/* as wide as the longest option: the field keeps its size whatever is chosen, and the list fits in it */}
      <div aria-hidden="true" className={`invisible h-0 overflow-hidden border-x whitespace-nowrap ${small ? "pr-7 pl-2.5 text-xs" : "pr-9 pl-3 text-sm"}`}>
        {options.map((o) => (
          <div key={o.value}>{o.label}</div>
        ))}
      </div>
      <button
        ref={fieldRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        // Firefox clicks a button when Space is released, even if its press was handled
        onKeyUp={(e) => e.key === " " && e.preventDefault()}
        onBlur={close}
        className={`${box} cursor-pointer text-left whitespace-nowrap`}
      >
        {label}
      </button>
      <Icon name="chevronDown" className={chevron} />

      {/* pressing in the surface keeps the focus on the field */}
      <div ref={surfaceRef} popover="manual" onMouseDown={(e) => e.preventDefault()} className={`morph ${small ? "rounded-md text-xs" : "rounded-lg text-sm"}`}>
        <div aria-hidden="true" onClick={close} className={`relative flex h-[calc(var(--field)-2px)] shrink-0 cursor-pointer items-center whitespace-nowrap ${small ? "pl-2.5" : "pl-3"}`}>
          {label}
          <Icon name="chevronDown" className={`morph-chevron ${chevron}`} />
        </div>
        <ul ref={listRef} id={listId} role="listbox" aria-labelledby={id} className="shrink-0 overflow-y-auto border-t border-card-border p-1 [scrollbar-width:none]">
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              onMouseMove={() => setActive(i)}
              onClick={() => pick(i)}
              style={{ "--i": i } as CSSProperties}
              className={`morph-option flex min-h-9 cursor-pointer items-center justify-between gap-1 rounded-md whitespace-nowrap transition-colors duration-150 ${small ? "px-1.5" : "px-2"} ${i === active ? "bg-surface-3 text-text" : i === selected ? "bg-surface-2 text-text" : "text-sub"}`}
            >
              {o.label}
              {i === selected && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
