import type { KeyboardEvent } from "react"
import { Icon } from "./Icon"

type StepperProps = {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  /** what is counted: names the group and the buttons ("players") */
  label: string
  unit?: string
}

const stepBtn =
  "flex w-11 items-center justify-center text-sub transition-colors duration-150 hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:w-12"

/** A small whole-number counter: - value +, with Arrow, Home and End keys on the value like a spinbutton. */
export const Stepper = ({ value, min, max, onChange, label, unit }: StepperProps) => {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)))
  const onKey = (e: KeyboardEvent) => {
    const next = { ArrowUp: value + 1, ArrowRight: value + 1, ArrowDown: value - 1, ArrowLeft: value - 1, Home: min, End: max }[e.key]
    if (next === undefined) return
    e.preventDefault()
    set(next)
  }
  return (
    <div role="group" aria-label={label} className="inline-flex min-h-10 items-stretch self-start divide-x divide-input-border overflow-hidden rounded-lg border border-input-border bg-input-bg pointer-coarse:min-h-11">
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} className={stepBtn} aria-label={`Fewer ${label}`}>
        <Icon name="minus" />
      </button>
      <div
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={unit ? `${value} ${unit}` : undefined}
        onKeyDown={onKey}
        className="num flex min-w-14 items-center justify-center px-3 font-mono text-sm font-bold text-text focus-visible:outline-offset-[-2px]"
      >
        {value}
      </div>
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} className={stepBtn} aria-label={`More ${label}`}>
        <Icon name="plus" />
      </button>
    </div>
  )
}
