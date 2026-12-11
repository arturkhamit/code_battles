import { useId, type CSSProperties, type ReactNode } from "react"

/**
 * One part of a task (the story, the input, the samples) as a plate of its own: a title strip and the text under it.
 * The strip sticks while a long part scrolls, so it is always clear which part is being read.
 */
export const SectionCard = ({ title, index = 0, children }: { title: string; index?: number; children: ReactNode }) => {
  const id = useId()
  return (
    <section aria-labelledby={id} style={{ "--i": Math.min(index, 8) } as CSSProperties} className="block-in min-w-0 rounded-lg border border-card-border bg-bg/45">
      <h3 id={id} className="sticky top-0 z-10 rounded-t-[7px] border-b border-card-border bg-surface-2 px-4 py-2 text-sm font-semibold text-text">
        {title}
      </h3>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </section>
  )
}
