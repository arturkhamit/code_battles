import { useId, type ReactNode } from "react"

/** A form section: a 14px heading, the controls, a divider above every section but the first. */
export const FormSection = ({ title, aside, children, render }: { title: string; aside?: ReactNode; children?: ReactNode; render?: (headingId: string) => ReactNode }) => {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-card-border pt-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-sm font-medium text-text">
          {title}
        </h3>
        {aside}
      </div>
      {render ? render(id) : children}
    </section>
  )
}
