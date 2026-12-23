import { useState, type InputHTMLAttributes, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { inputClass, turn } from "../lib/ui"
import { Icon } from "./ui/Icon"
import { Words } from "./ui/Words"

export const AuthShell = ({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) => (
  <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
    <Link to="/" className="flex items-center gap-2 rounded-lg">
      <Icon name="logo" className="h-7 w-7 text-main" />
      <span className="font-mono text-2xl font-bold text-text">codebattles</span>
    </Link>
    <main className="block-in w-full max-w-sm rounded-xl border border-card-border bg-sub-alt p-5 sm:p-8">
      <h1 className="text-2xl leading-8 font-semibold text-text"><Words>{title}</Words></h1>
      <p className="mt-1 text-sm text-sub"><Words>{subtitle}</Words></p>
      {children}
    </main>
    <p style={turn(2)} className="block-in text-sm text-sub pointer-coarse:[&_a]:inline-block pointer-coarse:[&_a]:py-3">{footer}</p>
  </div>
)

export const PasswordInput = (props: InputHTMLAttributes<HTMLInputElement>) => {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={`${inputClass} pr-11`} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-sub transition-colors hover:text-text pointer-coarse:h-11 pointer-coarse:w-11"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        <Icon name={show ? "eyeOff" : "eye"} className="h-5 w-5" />
      </button>
    </div>
  )
}
