import type { ReactNode } from "react"
import { Segmented } from "./Segmented"

type PhoneTabsProps<T extends string> = {
  name: string
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: ReactNode }[]
  /** what must stay in sight next to the tabs: the battle clock */
  aside?: ReactNode
}

/** Below lg the panels of an editor screen share one place; this bar picks one and stays at the top while it scrolls. */
export const PhoneTabs = <T extends string>({ name, label, value, onChange, options, aside }: PhoneTabsProps<T>) => (
  <div className="sticky top-0 z-20 -mx-4 -my-2 flex items-center gap-3 bg-bg px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:-mx-6 sm:px-6 lg:hidden">
    <Segmented name={name} label={label} value={value} onChange={onChange} options={options} size="sm" className="min-w-0 flex-1" />
    {aside}
  </div>
)
