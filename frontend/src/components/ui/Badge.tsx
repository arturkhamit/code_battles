import type { ReactNode } from "react"
import { Icon, type IconName } from "./Icon"

export type BadgeTone = "neutral" | "accent" | "win" | "loss" | "draw" | "warn"

const tones: Record<BadgeTone, string> = {
  neutral: "bg-input-bg text-sub",
  accent: "bg-accent/15 text-accent",
  win: "bg-win/15 text-win",
  loss: "bg-loss/15 text-loss",
  draw: "bg-draw/15 text-draw",
  warn: "bg-warn/15 text-warn",
}

/** A short status pill. Pair the colour with a word or an icon: colour alone says nothing to everyone. */
export const Badge = ({ tone = "neutral", icon, children, className = "" }: { tone?: BadgeTone; icon?: IconName; children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]} ${className}`}>
    {icon && <Icon name={icon} className="h-3.5 w-3.5" />}
    {children}
  </span>
)
