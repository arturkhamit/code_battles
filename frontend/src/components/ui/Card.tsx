import type { ReactNode } from "react"
import { turn } from "../../lib/ui"

export type CardVariant = "default" | "highlight" | "result-win" | "result-loss" | "result-draw"

const variants: Record<CardVariant, string> = {
  default: "border-card-border bg-sub-alt",
  highlight: "border-accent/50 bg-sub-alt",
  "result-win": "border-win/50 bg-win/10",
  "result-loss": "border-loss/50 bg-loss/10",
  "result-draw": "border-draw/40 bg-draw/10",
}

type CardProps = {
  children: ReactNode
  variant?: CardVariant
  className?: string
  title?: string
  /** right side of the title row */
  aside?: ReactNode
  /** its place among the cards of the page: they come in one after another */
  order?: number
  "aria-label"?: string
  /** a step of the tab's guide points at this card (components/guide/steps.ts) */
  "data-tour"?: string
}

export const Card = ({ children, variant = "default", className = "", title, aside, order = 0, "aria-label": ariaLabel, "data-tour": tour }: CardProps) => (
  <section style={turn(order)} className={`block-in relative flex min-w-0 flex-col overflow-hidden rounded-xl border p-4 sm:p-5 ${variants[variant]} ${className}`} aria-label={ariaLabel ?? title} data-tour={tour}>
    {(title || aside) && (
      <div className="mb-3 flex items-center justify-between gap-3">
        {title && <h2 className="text-base font-semibold text-text">{title}</h2>}
        {aside}
      </div>
    )}
    {children}
  </section>
)
