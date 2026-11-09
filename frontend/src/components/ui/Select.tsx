import type { SelectHTMLAttributes } from "react"
import { inputClass } from "../../lib/ui"
import { Icon } from "./Icon"

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "size"> & {
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  size?: "md" | "sm"
}

/** A native <select> (keyboard, screen readers and the phone's picker stay) drawn in the project's control style. */
export const Select = ({ options, onChange, size = "md", className = "", ...rest }: SelectProps) => (
  <div className={`relative ${className}`}>
    <select
      {...rest}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass} cursor-pointer appearance-none [&>option]:bg-input-bg [&>option]:text-text ${
        size === "sm" ? "min-h-8 rounded-md py-0 pr-8 pl-2.5 text-xs pointer-coarse:min-h-10" : "pr-9"
      }`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
    <Icon name="chevronDown" className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-sub ${size === "sm" ? "right-2 h-3.5 w-3.5" : "right-3 h-4 w-4"}`} />
  </div>
)
