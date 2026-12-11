import type { ReactNode } from "react"

/**
 * Opens and closes by unfolding: the row grows from 0fr to 1fr while the content fades up 8px, a beat later
 * (the fold on arturkhamitov.online). Closed, it is out of the tab order and catches no clicks.
 */
export const Fold = ({ open, className = "", children }: { open: boolean; className?: string; children: ReactNode }) => (
  <div
    className={`grid transition-[grid-template-rows] duration-500 ease-unfold motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"} ${className}`}
    inert={!open}
  >
    <div className="min-h-0 overflow-hidden">
      <div className={`transition-[opacity,transform] duration-[450ms] ease-unfold motion-reduce:transition-none ${open ? "translate-y-0 opacity-100 delay-[80ms]" : "translate-y-2 opacity-0"}`}>
        {children}
      </div>
    </div>
  </div>
)
