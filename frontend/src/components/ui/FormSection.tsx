import { useId, type ReactNode } from "react"

/**
 * A form section: heading and hint on the left, the controls on the right at their own width (md+), stacked on phones.
 * A divider above every section but the first. The hint's id is `${headingId}-hint`.
 */
export const FormSection = ({ title, hint, aside, children, render, tour }: { title: string; hint?: ReactNode; aside?: ReactNode; tour?: string; children?: ReactNode; render?: (headingId: string) => ReactNode }) => {
  const id = useId()
  return (
    <section data-tour={tour} aria-labelledby={id} className="flex flex-col gap-3 border-t border-card-border pt-6 first:border-t-0 first:pt-0 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-x-8">
      <div className="flex flex-col gap-1">
        <h3 id={id} className="text-sm font-medium text-text">
          {title}
        </h3>
        {hint && (
          <p id={`${id}-hint`} className="text-xs text-sub">
            {hint}
          </p>
        )}
        {aside}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">{render ? render(id) : children}</div>
    </section>
  )
}
