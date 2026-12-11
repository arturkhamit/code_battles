import type { ReactNode } from "react"
import { Words } from "./Words"

/** The one visible h1 of a page: 24/32 semibold, a line of context under it, actions on the right. */
export const PageHeader = ({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div className="min-w-0">
      <h1 className="text-2xl leading-8 font-semibold text-text"><Words>{title}</Words></h1>
      {children && <p className="mt-1 max-w-prose text-sm text-sub"><Words>{children}</Words></p>}
    </div>
    {actions && <div className="block-in">{actions}</div>}
  </header>
)
