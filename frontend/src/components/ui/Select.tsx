import type { CSSProperties, SelectHTMLAttributes } from "react"
import { inputClass } from "../../lib/ui"
import { Icon } from "./Icon"

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "size" | "value"> & {
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  size?: "md" | "sm"
}

/**
 * A native <select> (keyboard, screen readers and the phone's picker stay) in the project's control style.
 * With a mouse the field itself grows into its list and back (globals.css, after starc007's 21st.dev Morph Select).
 */
export const Select = ({ options, onChange, size = "md", className = "", ...rest }: SelectProps) => {
  const box = `${inputClass} ${size === "sm" ? "min-h-8 rounded-md py-0 pr-8 pl-2.5 text-xs pointer-coarse:min-h-10" : "pr-9"}`
  return (
    <div className={`morph-select relative ${className}`}>
      {/* keeps the closed field's place while the field, lifted out of the flow, is wider */}
      <span aria-hidden="true" className={`morph-sizer invisible ${box}`}>
        {options.find((o) => o.value === rest.value)?.label}
      </span>
      <select {...rest} onChange={(e) => onChange(e.target.value)} className={`${box} cursor-pointer appearance-none [&>option]:bg-input-bg [&>option]:text-text`}>
        {options.map((o, i) => (
          <option key={o.value} value={o.value} style={{ "--i": i } as CSSProperties}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 text-sub ${size === "sm" ? "right-2 h-3.5 w-3.5" : "right-3 h-4 w-4"}`} />
    </div>
  )
}
