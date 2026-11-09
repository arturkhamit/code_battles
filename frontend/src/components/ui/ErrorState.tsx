import type { ReactNode } from "react"
import { Button } from "./Button"

type ErrorStateProps = { title?: string; message: string; onRetry?: () => void; retryLabel?: string; children?: ReactNode; className?: string }

/** A request failed: the server's message, and a way to try again. (ErrorBanner is for form errors with field details.) */
export const ErrorState = ({ title, message, onRetry, retryLabel = "Try again", children, className = "" }: ErrorStateProps) => (
  <div role="alert" className={`flex flex-col items-start gap-2 rounded-lg border border-error/40 bg-error/10 p-4 text-sm text-error ${className}`}>
    {title && <p className="font-semibold">{title}</p>}
    <p className={title ? "text-error/90" : "font-medium"}>{message}</p>
    {(onRetry || children) && (
      <div className="mt-1 flex flex-wrap gap-2">
        {onRetry && (
          <Button size="sm" variant="danger" icon="refresh" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
        {children}
      </div>
    )}
  </div>
)
