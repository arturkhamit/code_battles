import type { Ref } from "react"
import { btn } from "../../lib/ui"
import { Icon } from "./Icon"

/** The phone menu's toggle: the icon turns a quarter as it swaps, on a slight overshoot (as on arturkhamitov.online). */
export const MenuButton = ({ open, onToggle, controls, className = "", ref }: { open: boolean; onToggle: () => void; controls: string; className?: string; ref?: Ref<HTMLButtonElement> }) => (
  <button
    ref={ref}
    type="button"
    onClick={onToggle}
    aria-expanded={open}
    aria-controls={controls}
    aria-label={open ? "Close menu" : "Open menu"}
    className={`${btn.ghost} px-2 ${className}`}
  >
    <span className={`grid transition-transform duration-[350ms] ease-overshoot motion-reduce:transition-none ${open ? "rotate-90" : ""}`}>
      <Icon name={open ? "x" : "menu"} className="h-5 w-5" />
    </span>
  </button>
)
