import type { ReactNode } from "react"

type EmptyStateProps = { title: string; children?: ReactNode; action?: ReactNode; className?: string }

/** Nothing here yet: say why and what to do next. Plain text in its card, no frame or icon of its own. */
export const EmptyState = ({ title, children, action, className = "" }: EmptyStateProps) => (
  <div className={`flex flex-col items-start gap-1 animate-appear py-1 text-sm ${className}`}>
    <p className="font-medium text-text">{title}</p>
    {children && <div className="text-sub">{children}</div>}
    {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
  </div>
)
