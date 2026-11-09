import type { ButtonHTMLAttributes } from "react"
import { buttonClass, type ButtonVariant } from "../../lib/ui"
import { Icon, type IconName } from "./Icon"

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: "md" | "sm"
  /** shows a spinner instead of the icon and blocks clicks; keep the label, change it only if the action reads better */
  loading?: boolean
  icon?: IconName
}

/** One primary per screen. type defaults to "button": a submit button says so. */
export const Button = ({ variant = "secondary", size = "md", loading = false, icon, type = "button", className = "", disabled, children, ...rest }: ButtonProps) => (
  <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`${buttonClass(variant, size)} ${className}`} {...rest}>
    {loading ? <Icon name="refresh" className={`animate-spin ${size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"}`} /> : icon && <Icon name={icon} className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />}
    {children}
  </button>
)
