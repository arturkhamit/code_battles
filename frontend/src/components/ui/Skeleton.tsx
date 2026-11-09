/** A pulsing placeholder block; size it with className. Hidden from screen readers: the container says it is busy. */
export const Skeleton = ({ className = "" }: { className?: string }) => (
  <div aria-hidden="true" className={`animate-pulse rounded bg-input-bg ${className}`} />
)
