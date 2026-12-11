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
// lg is about 1.4x md: league badges, the one badge people look for
const sizes = {
  md: { box: "gap-1 px-2.5 py-0.5 text-xs", icon: "h-3.5 w-3.5" },
  lg: { box: "gap-1.5 px-3.5 py-1 text-lg leading-6", icon: "h-5 w-5" },
}

export const Badge = ({ tone = "neutral", icon, size = "md", children, className = "" }: { tone?: BadgeTone; icon?: IconName; size?: keyof typeof sizes; children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center rounded-full font-semibold whitespace-nowrap ${sizes[size].box} ${tones[tone]} ${className}`}>
    {icon && <Icon name={icon} className={sizes[size].icon} />}
    {children}
  </span>
)
