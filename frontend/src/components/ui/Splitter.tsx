import { Children, Fragment, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"

type SplitterProps = {
  /** "vertical": a bar between columns, dragged sideways; "horizontal": between rows, dragged up and down */
  orientation: "vertical" | "horizontal"
  label: string
  /** read out by screen readers, 0..valueMax (default 100) */
  valueNow: number
  valueMax?: number
  valueText?: string
  onStart: () => void
  /** pixels moved since the drag started */
  onDrag: (moved: number) => void
  /** arrow keys: -1 or +1 */
  onStep: (dir: -1 | 1) => void
  onReset: () => void
  className?: string
}

/** A drag handle between two panes, as in LeetCode: mouse, touch, arrow keys; double-click resets. */
export const Splitter = ({ orientation, label, valueNow, valueMax = 100, valueText, onStart, onDrag, onStep, onReset, className = "" }: SplitterProps) => {
  const from = useRef<number | null>(null)
  const vertical = orientation === "vertical"
  const pos = (e: PointerEvent) => (vertical ? e.clientX : e.clientY)
  const keys: Record<string, -1 | 1> = vertical ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 }
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={valueMax}
      aria-valuenow={Math.round(valueNow)}
      aria-valuetext={valueText}
      title="Drag to resize, double-click to reset"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault() // no text selection while dragging
        e.currentTarget.focus() // preventDefault skips the focus a click gives; keep the arrow keys working
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = pos(e)
        onStart()
      }}
      onPointerMove={(e) => {
        if (from.current !== null) onDrag(pos(e) - from.current)
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
      onKeyDown={(e: KeyboardEvent) => {
        const dir = keys[e.key]
        if (!dir) return
        e.preventDefault()
        onStep(dir)
      }}
      onDoubleClick={onReset}
      className={`group shrink-0 touch-none items-center justify-center rounded-full outline-none ${vertical ? "w-4 cursor-col-resize self-stretch" : "h-4 cursor-row-resize"} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`rounded-full bg-card-border transition-colors duration-150 group-hover:bg-accent group-focus-visible:bg-accent group-active:bg-accent ${vertical ? "h-12 w-1" : "h-1 w-12"}`}
      />
    </div>
  )
}

const read = (key: string, fallback: number[]) => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null")
    return Array.isArray(v) && v.length === fallback.length && v.every((n) => typeof n === "number" && n > 0) ? v : fallback
  } catch {
    return fallback
  }
}

type PanesProps = {
  /** where the sizes are remembered */
  id: string
  /** starting shares in percent, one per child */
  initial: number[]
  /** smallest share of each pane, percent */
  min: number[]
  /** pane names for the handles' accessible names */
  labels: string[]
  /** the layout below xl (a grid); from xl up the panes sit in a row with handles between them */
  className: string
  children: ReactNode
}

/**
 * Columns whose widths the player drags, from xl up. Below xl the wrappers are display: contents,
 * so the children stay plain items of the grid in className.
 */
export const Panes = ({ id, initial, min, labels, className, children }: PanesProps) => {
  const key = `cb_panes_${id}`
  const box = useRef<HTMLDivElement>(null)
  const [sizes, setSizes] = useState(() => read(key, initial))
  const start = useRef(sizes)
  const panes = Children.toArray(children)

  const set = (next: number[]) => {
    setSizes(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // storage blocked: the sizes last for this visit
    }
  }
  /** move the border after pane i by delta percent, starting from `base` */
  const shift = (base: number[], i: number, delta: number) => {
    const total = base[i] + base[i + 1]
    const a = Math.min(total - min[i + 1], Math.max(min[i], base[i] + delta))
    const next = [...base]
    next[i] = a
    next[i + 1] = total - a
    set(next)
  }

  return (
    <div ref={box} className={`${className} xl:flex xl:gap-0`}>
      {panes.map((pane, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <Splitter
              orientation="vertical"
              label={`Resize ${labels[i - 1]} and ${labels[i]}`}
              valueNow={sizes.slice(0, i).reduce((a, b) => a + b, 0)}
              onStart={() => (start.current = sizes)}
              onDrag={(px) => shift(start.current, i - 1, (px / (box.current?.clientWidth || 1)) * 100)}
              onStep={(dir) => shift(sizes, i - 1, dir * 2)}
              onReset={() => set(initial)}
              className="hidden xl:flex"
            />
          )}
          <div className="contents xl:flex xl:min-h-0 xl:min-w-0 xl:flex-col xl:*:min-h-0 xl:*:flex-1" style={{ flex: `${sizes[i]} 1 0%` }}>
            {pane}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
