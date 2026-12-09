import { Icon } from "./Icon"

type TimerProps = {
  /** what the screen reader calls it ("Time left") */
  label: string
  /** the time as shown, e.g. "04:59" */
  time: string
  /** the last stretch: red, so it is noticed without reading the digits */
  urgent?: boolean
}

/**
 * The battle clock as a pill: icon and fixed-width digits (after cult-ui's 21st.dev Timer).
 * Not a live region: a clock announced every second drowns everything else.
 */
export const Timer = ({ label, time, urgent = false }: TimerProps) => (
  <span
    role="timer"
    aria-label={label}
    className={`num inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-base font-bold transition-colors duration-300 ${
      urgent ? "bg-error/12 text-error ring-1 ring-error/30 ring-inset" : "bg-surface-2 text-text ring-1 ring-card-border ring-inset"
    }`}
  >
    <Icon name="clock" className="h-4 w-4 shrink-0 opacity-80" />
    {time}
  </span>
)
