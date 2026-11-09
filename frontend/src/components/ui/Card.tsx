import type { ReactNode } from "react"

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
  "aria-label"?: string
}

export const Card = ({ children, variant = "default", className = "", title, aside, "aria-label": ariaLabel }: CardProps) => (
  <section className={`flex min-w-0 flex-col overflow-hidden rounded-xl border p-4 sm:p-5 ${variants[variant]} ${className}`} aria-label={ariaLabel ?? title}>
    {(title || aside) && (
      <div className="mb-3 flex items-center justify-between gap-3">
        {title && <h2 className="font-mono text-lg font-bold text-text">{title}</h2>}
        {aside}
      </div>
    )}
    {children}
  </section>
)
