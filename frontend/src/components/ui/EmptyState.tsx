import type { ReactNode } from "react"
import { Icon, type IconName } from "./Icon"

type EmptyStateProps = { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode; className?: string }

/** Nothing here yet: say why and what to do next. */
export const EmptyState = ({ icon, title, children, action, className = "" }: EmptyStateProps) => (
  <div className={`flex flex-col items-start gap-2 rounded-lg border border-dashed border-input-border p-4 text-sm ${className}`}>
    {icon && (
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-2 text-sub">
        <Icon name={icon} className="h-5 w-5" />
      </span>
    )}
    <p className="font-medium text-text">{title}</p>
    {children && <div className="text-sub">{children}</div>}
    {action && <div className="mt-1 flex flex-wrap gap-2">{action}</div>}
  </div>
)
