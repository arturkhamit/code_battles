import { useLayoutEffect, useRef, type ReactNode } from "react"

type Option<T extends string> = { value: T; label: ReactNode; disabled?: boolean }

type SegmentedProps<T extends string> = {
  name: string
  value: T
  onChange: (value: T) => void
  options: Option<T>[]
  /** name of the group when no visible heading is tied to it with labelledBy */
  label?: string
  labelledBy?: string
  size?: "md" | "sm"
  /** options as wide as their labels from sm up (full width on phones), instead of sharing the whole row */
  fit?: boolean
  disabled?: boolean
  className?: string
}

/**
 * Radios dressed as one row of buttons: arrow keys, one tab stop and form semantics come from the browser.
 * The raised pill slides to the checked option (after balick's 21st.dev Segmented Control, CSS instead of motion).
 */
export const Segmented = <T extends string>({ name, value, onChange, options, label, labelledBy, size = "md", fit = false, disabled, className = "" }: SegmentedProps<T>) => {
  const group = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)

  // the pill is placed straight on the DOM: measuring layout needs no re-render
  useLayoutEffect(() => {
    const root = group.current
    const el = pill.current
    if (!root || !el) return
    let placed = false
    const place = () => {
      const target = root.querySelector<HTMLElement>("label:has(input:checked)")
      el.style.opacity = target ? "1" : "0"
      if (!target) return
      el.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`
      el.style.width = `${target.offsetWidth}px`
      el.style.height = `${target.offsetHeight}px`
      // no slide from the corner on first paint
      if (!placed) requestAnimationFrame(() => (el.dataset.ready = ""))
      placed = true
    }
    place()
    if (typeof ResizeObserver === "undefined") return // jsdom
    const ro = new ResizeObserver(place)
    ro.observe(root)
    return () => ro.disconnect()
  }, [value, options.length])

  return (
  <div
    ref={group}
    role="radiogroup"
    aria-label={label}
    aria-labelledby={labelledBy}
    className={`relative gap-1 rounded-[10px] bg-bg p-1 ring-1 ring-card-border ring-inset ${fit ? "grid w-full grid-flow-col auto-cols-auto sm:inline-grid sm:w-fit sm:auto-cols-max" : "grid"} ${className}`}
    style={fit ? undefined : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
  >
    <span
      ref={pill}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 rounded-md bg-surface-4 opacity-0 shadow-[0_1px_2px_rgb(0_0_0/0.4)] motion-safe:data-ready:transition-[transform,width,height] motion-safe:data-ready:duration-300 motion-safe:data-ready:ease-[cubic-bezier(0.23,1,0.32,1)]"
    />
    {options.map((o) => {
      const active = o.value === value
      const off = disabled || o.disabled
      return (
        <label
          key={o.value}
          className={`relative flex cursor-pointer items-center justify-center gap-1.5 text-center font-medium transition-colors duration-150 select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
            size === "sm" ? "min-h-7 rounded-md px-2.5 text-xs pointer-coarse:min-h-9" : `min-h-9 rounded-md text-sm pointer-coarse:min-h-10 ${fit ? "px-2.5 sm:min-w-14 sm:px-4 lg:max-xl:min-w-10 lg:max-xl:px-2 xl:min-w-20" : "px-3"}`
          } ${off ? "cursor-not-allowed opacity-50" : ""} ${
            active ? "text-text" : "text-sub hover:text-text"
          }`}
        >
          <input type="radio" name={name} value={o.value} checked={active} disabled={off} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      )
    })}
  </div>
  )
}
