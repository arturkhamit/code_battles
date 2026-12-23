import { Link } from "react-router-dom"
import { deltaTone, formatDelta } from "../../lib/rating"
import type { League, LeagueKey } from "../../types/rating"
import { Badge, type BadgeTone } from "../ui/Badge"
import { Icon } from "../ui/Icon"

const leagueTone: Record<LeagueKey, BadgeTone> = { bronze: "neutral", silver: "neutral", gold: "warn", platinum: "accent", diamond: "accent", master: "accent" }

export const LeagueBadge = ({ league, size = "lg" }: { league: League; size?: "md" | "lg" }) => (
  <Badge tone={leagueTone[league.key] ?? "neutral"} icon="shield" size={size}>
    {league.label}
  </Badge>
)

/** A rating number; "~1200" (about 1200) while the first 10 games have not settled it. */
export const Rating = ({ value, provisional, className = "" }: { value: number; provisional?: boolean; className?: string }) => (
  <span className={`num whitespace-nowrap ${className}`} title={provisional ? "Provisional: fewer than 10 rated games" : undefined}>
    {provisional && <span aria-hidden="true" className="text-sub">~</span>}
    {value}
    {provisional && <span className="sr-only"> (provisional)</span>}
  </span>
)

/** +22 / −18 with an arrow: never colour alone. */
export const Delta = ({ value, className = "" }: { value: number; className?: string }) => (
  <span className={`num inline-flex items-center gap-0.5 font-semibold whitespace-nowrap ${deltaTone(value)} ${className}`}>
    <Icon name={value > 0 ? "arrowUp" : value < 0 ? "arrowDown" : "minus"} className="h-3.5 w-3.5" />
    {formatDelta(value)}
  </span>
)

const formStyle = { W: "bg-win/15 text-win", L: "bg-loss/15 text-loss", D: "bg-draw/15 text-draw" } as const
const formName = { W: "win", L: "loss", D: "draw" } as const

/** The last results as letters (W, D, L), as the API sends them: newest first. */
export const FormDots = ({ form }: { form: ("W" | "L" | "D")[] }) =>
  form.length === 0 ? (
    <span className="text-sub">&mdash;</span>
  ) : (
    <ol className="flex flex-wrap gap-1" aria-label={`Last ${form.length} results, newest first`}>
      {form.map((r, i) => (
        <li key={i} className={`flex h-6 w-6 items-center justify-center rounded text-xs font-semibold ${formStyle[r]}`}>
          <span aria-hidden="true">{r}</span>
          <span className="sr-only">{formName[r]}</span>
        </li>
      ))}
    </ol>
  )

export const Avatar = ({ username, className = "h-7 w-7 text-xs" }: { username: string; className?: string }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold text-text uppercase ${className}`} aria-hidden="true">
    {username.slice(0, 2)}
  </span>
)

export const PlayerLink = ({ username, className = "" }: { username: string; className?: string }) => (
  <Link to={`/players/${encodeURIComponent(username)}`} className={`font-medium break-words text-text hover:text-accent hover:underline ${className}`}>
    {username}
  </Link>
)
