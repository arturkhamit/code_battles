import type { ReactNode } from "react"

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
  disabled?: boolean
  className?: string
}

/** Radios dressed as one row of buttons: arrow keys, one tab stop and form semantics come from the browser. */
export const Segmented = <T extends string>({ name, value, onChange, options, label, labelledBy, size = "md", disabled, className = "" }: SegmentedProps<T>) => (
  <div
    role="radiogroup"
    aria-label={label}
    aria-labelledby={labelledBy}
    className={`grid gap-1.5 ${className}`}
    style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
  >
    {options.map((o) => {
      const active = o.value === value
      const off = disabled || o.disabled
      return (
        <label
          key={o.value}
          className={`flex cursor-pointer items-center justify-center gap-1.5 border text-center font-medium transition-colors duration-150 select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
            size === "sm" ? "min-h-8 rounded-md px-2.5 text-xs pointer-coarse:min-h-10" : "min-h-10 rounded-lg px-3 text-sm pointer-coarse:min-h-11"
          } ${off ? "cursor-not-allowed opacity-50" : ""} ${
            active ? "border-accent bg-accent/15 text-text" : "border-input-border bg-input-bg text-sub hover:border-sub hover:text-text"
          }`}
        >
          <input type="radio" name={name} value={o.value} checked={active} disabled={off} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      )
    })}
  </div>
)
