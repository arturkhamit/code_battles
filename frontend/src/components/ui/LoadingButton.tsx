import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { buttonClass, type ButtonVariant } from "../../lib/ui"
import { Icon, type IconName } from "./Icon"

// Adapted from ddoemonn's Loading Button (21st.dev): the same state machine, the motion library swapped for CSS transitions.

type AsyncActionStatus = "idle" | "pending" | "success" | "error"

/** Runs an async action once at a time; success / error stay for `resetAfter` ms, then back to idle. A throw or rejection is an error. */
function useAsyncAction(action: () => unknown, resetAfter = 1400) {
  const [status, setStatus] = useState<AsyncActionStatus>("idle")
  const phase = useRef<AsyncActionStatus>("idle")
  const runId = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)
  const act = useRef(action)

  useEffect(() => {
    act.current = action
  })

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const run = useCallback(() => {
    if (phase.current === "pending") return
    clear()
    const id = ++runId.current
    phase.current = "pending"
    setStatus("pending")
    const settle = (next: "success" | "error") => {
      if (!alive.current || id !== runId.current) return
      phase.current = next
      setStatus(next)
      timer.current = setTimeout(() => {
        if (!alive.current || id !== runId.current) return
        phase.current = "idle"
        setStatus("idle")
      }, resetAfter)
    }
    Promise.resolve()
      .then(() => act.current())
      .then(
        () => settle("success"),
        () => settle("error"),
      )
  }, [clear, resetAfter])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clear()
    }
  }, [clear])

  return { status, run, pending: status === "pending" }
}

type LoadingButtonProps = {
  onAction: () => unknown
  children: string
  pendingLabel?: string
  successLabel?: string
  errorLabel?: string
  icon?: IconName
  variant?: ButtonVariant
  size?: "md" | "sm"
  resetAfter?: number
  disabled?: boolean
  className?: string
  title?: string
  "aria-describedby"?: string
}

/**
 * A button whose label turns into pending, done or failed in place. All four faces share one grid cell,
 * so the button keeps the width of the longest one and never jumps.
 */
export const LoadingButton = ({
  onAction,
  children,
  pendingLabel = children,
  successLabel = "Done",
  errorLabel = "Try again",
  icon,
  variant = "secondary",
  size = "md",
  resetAfter,
  disabled = false,
  className = "",
  ...rest
}: LoadingButtonProps) => {
  const { status, run, pending } = useAsyncAction(onAction, resetAfter)
  const iconClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
  const faces: { key: AsyncActionStatus; text: string; tone: string; icon: ReactNode }[] = [
    { key: "idle", text: children, tone: "", icon: icon && <Icon name={icon} className={iconClass} /> },
    { key: "pending", text: pendingLabel, tone: "text-text/75", icon: <Icon name="refresh" className={`${iconClass} motion-safe:animate-spin`} /> },
    { key: "success", text: successLabel, tone: "text-main", icon: <Icon name="check" className={iconClass} /> },
    { key: "error", text: errorLabel, tone: "", icon: <Icon name="x" className={`${iconClass} text-error`} /> },
  ]
  const label = faces.find((f) => f.key === status)?.text ?? children

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-busy={pending || undefined}
        onClick={run}
        className={`${buttonClass(variant, size)} ${className}`}
        {...rest}
      >
        <span aria-hidden className="grid place-items-center">
          {faces.map((f) => (
            <span
              key={f.key}
              className={`col-start-1 row-start-1 flex items-center gap-1.5 whitespace-nowrap transition-[opacity,translate,filter] duration-200 ease-out motion-reduce:transition-none ${f.tone} ${
                f.key === status ? "opacity-100" : "pointer-events-none translate-y-0.5 opacity-0 blur-[2px]"
              }`}
            >
              {f.icon}
              {f.text}
            </span>
          ))}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {status === "success" ? successLabel : status === "error" ? errorLabel : ""}
      </span>
    </>
  )
}
