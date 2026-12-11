import { useEffect, useState, type ReactNode } from "react"
import type { Language, SubmitStatus } from "../types/battle"
import { TestsBar } from "./ui/TestsBar"

/** what went to the judge, for the log shown while it runs */
export type Sent = { language: Language; lines: number }

/**
 * While the judge runs: a short terminal-style log (after kokonut ui's 21st.dev AI Loading State).
 * The judge reports nothing until the verdict, so every line is a fact: what was sent, the time it has taken.
 */
const JudgingLog = ({ sent }: { sent: Sent | null }) => {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const lines = [
    sent && `sent ${sent.lines} ${sent.lines === 1 ? "line" : "lines"} of ${sent.language === "cpp" ? "C++17" : "Python 3"}`,
    sent?.language === "cpp" ? "compiling, then running the tests" : "running the tests",
    seconds >= 6 && "still running: each test may use its full time limit",
  ].filter((l): l is string => Boolean(l))
  return (
    <>
      <span className="flex items-center gap-2 font-semibold">
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 motion-safe:animate-spin" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Judging your code
        <span className="num ml-auto text-xs font-normal text-sub" aria-hidden="true">
          {seconds} s
        </span>
      </span>
      <ol className="mt-2 flex flex-col gap-1 rounded-md bg-bg px-2 py-1.5 font-mono text-xs" aria-hidden="true">
        {lines.map((l, i) => (
          <li key={l} className="flex gap-3 transition-[opacity,translate] duration-300 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none">
            <span className="num w-3 text-right text-sub select-none">{i + 1}</span>
            <span className="text-text">{l}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

/** The judge's answer under the editor: in battles, in training and in the landing's demo duel. */
export const VerdictPanel = ({ status, isSpectator, idleText, sent }: { status: SubmitStatus; isSpectator: boolean; idleText: string; sent: Sent | null }) => {
  let tone = "border-input-border text-sub"
  let body: ReactNode = isSpectator ? "Spectating: you can watch, not submit." : idleText
  if (!isSpectator && status.kind === "running") {
    tone = "border-yellow/50 bg-yellow/5 text-yellow"
    body = (
      <>
        <JudgingLog sent={sent} />
        <div className="mt-3"><TestsBar state="running" /></div>
      </>
    )
  } else if (!isSpectator && status.kind === "accepted") {
    tone = "border-main/60 bg-main/10 text-main"
    body = (
      <>
        <span className="block animate-appear font-semibold">{status.message}</span>
        {status.tests && <div className="mt-2"><TestsBar state="passed" passed={status.tests.passed} total={status.tests.total} /></div>}
        {status.detail && <span className="mt-0.5 block animate-appear text-xs text-sub">{status.detail}</span>}
      </>
    )
  } else if (!isSpectator && status.kind === "wrong") {
    tone = "border-error/60 bg-error/10 text-error"
    body = (
      <>
        <span className="block animate-appear font-semibold">{status.message}</span>
        {status.tests && <div className="mt-2"><TestsBar state="failed" passed={status.tests.passed} total={status.tests.total} /></div>}
        {status.stats && <span className="mt-0.5 block animate-appear text-xs text-sub">{status.stats}</span>}
        {status.detail && (
          <pre className="mt-2 animate-appear max-h-40 overflow-auto rounded bg-bg p-2 font-mono text-xs whitespace-pre-wrap text-text">
            {status.detail}
          </pre>
        )}
      </>
    )
  } else if (!isSpectator && status.kind === "error") {
    tone = "border-error/60 bg-error/10 text-error"
    body = <span className="block animate-appear whitespace-pre-wrap">{status.message}</span>
  }
  return (
    <div role="status" className={`min-h-full rounded-lg border px-3 py-2 text-sm ${tone}`}>
      {body}
    </div>
  )
}
