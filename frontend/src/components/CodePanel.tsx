import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react"
import type { BattlePhase, Language, SubmitStatus } from "../types/battle"
import { Button } from "./ui/Button"
import { Icon } from "./ui/Icon"
import { Segmented } from "./ui/Segmented"
import { Splitter } from "./ui/Splitter"
import { TestsBar } from "./ui/TestsBar"

type CodePanelProps = {
  phase: BattlePhase
  isSpectator: boolean
  submitStatus: SubmitStatus
  onSubmit: (code: string, language: Language) => void
  disabled?: boolean
  /** why submitting is off, said under the button (a cooldown, no task yet) */
  disabledReason?: string
  /** localStorage key of the draft; the panel remembers the code per task */
  draftKey?: string
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>
}

const INDENT = "    "
const LANG_KEY = "cb_language"
const OUT_KEY = "cb_output"
const MIN_OUT = 56

/** open or folded, and the height the player dragged it to (0: as tall as its content) */
type Output = { open: boolean; height: number }

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage blocked: drafts are a convenience only
  }
}

type Sent = { language: Language; lines: number }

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
        <span className="num ml-auto font-mono text-xs font-normal text-sub" aria-hidden="true">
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

/** one line for the folded output, so a verdict is never hidden entirely */
const summary = (status: SubmitStatus, isSpectator: boolean, idleText: string): { text: string; tone: string } => {
  if (isSpectator) return { text: "Spectating", tone: "text-sub" }
  if (status.kind === "running") return { text: "Judging your code…", tone: "text-yellow" }
  if (status.kind === "accepted") return { text: status.message, tone: "text-main" }
  if (status.kind === "wrong" || status.kind === "error") return { text: status.message, tone: "text-error" }
  return { text: idleText, tone: "text-sub" }
}

const VerdictPanel = ({ status, isSpectator, idleText, sent }: { status: SubmitStatus; isSpectator: boolean; idleText: string; sent: Sent | null }) => {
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
        <span className="font-semibold">{status.message}</span>
        {status.tests && <div className="mt-2"><TestsBar state="passed" passed={status.tests.passed} total={status.tests.total} /></div>}
        {status.detail && <span className="mt-0.5 block text-xs text-sub">{status.detail}</span>}
      </>
    )
  } else if (!isSpectator && status.kind === "wrong") {
    tone = "border-error/60 bg-error/10 text-error"
    body = (
      <>
        <span className="font-semibold">{status.message}</span>
        {status.tests && <div className="mt-2"><TestsBar state="failed" passed={status.tests.passed} total={status.tests.total} /></div>}
        {status.stats && <span className="mt-0.5 block text-xs text-sub">{status.stats}</span>}
        {status.detail && (
          <pre className="mt-2 max-h-40 overflow-auto rounded bg-bg p-2 font-mono text-xs whitespace-pre-wrap text-text">
            {status.detail}
          </pre>
        )}
      </>
    )
  } else if (!isSpectator && status.kind === "error") {
    tone = "border-error/60 bg-error/10 text-error"
    body = <span className="whitespace-pre-wrap">{status.message}</span>
  }
  return (
    <div role="status" className={`min-h-full rounded-lg border px-3 py-2 text-sm ${tone}`}>
      {body}
    </div>
  )
}

export const CodePanel = ({
  phase,
  isSpectator,
  submitStatus,
  onSubmit,
  disabled = false,
  disabledReason,
  draftKey,
  textareaRef,
}: CodePanelProps) => {
  const [code, setCode] = useState(() => (draftKey ? read(draftKey) ?? "" : ""))
  const [language, setLanguage] = useState<Language>(() => (read(LANG_KEY) === "cpp" ? "cpp" : "python"))
  const tabMovesFocus = useRef(false)
  const uid = useId()
  const [sent, setSent] = useState<Sent | null>(null)
  const [out, setOutState] = useState<Output>(() => {
    try {
      const v = JSON.parse(read(OUT_KEY) ?? "null") as Partial<Output> | null
      // a height saved on a taller window is capped, so the output never swallows the editor on load
      const cap = Math.max(MIN_OUT, Math.round(window.innerHeight * 0.4))
      return { open: v?.open !== false, height: typeof v?.height === "number" && v.height >= MIN_OUT ? Math.min(v.height, cap) : 0 }
    } catch {
      return { open: true, height: 0 }
    }
  })
  const formRef = useRef<HTMLFormElement>(null)
  const outRef = useRef<HTMLDivElement>(null)
  const dragFrom = useRef(0)
  const setOut = (next: Output) => {
    setOutState(next)
    write(OUT_KEY, JSON.stringify(next))
  }
  /** the editor keeps at least ~8 rows: the output takes at most 60% of the panel */
  const resize = (h: number) => setOut({ open: true, height: Math.round(Math.min((formRef.current?.clientHeight ?? 600) * 0.6, Math.max(MIN_OUT, h))) })

  useEffect(() => {
    if (!draftKey) return
    const t = setTimeout(() => write(draftKey, code), 400)
    return () => clearTimeout(t)
  }, [code, draftKey])

  const canEdit = phase === "active" && !isSpectator
  const idleText = canEdit ? "No submission yet." : phase === "lobby" ? "The editor opens when the battle starts." : "Editing is closed."
  const running = submitStatus.kind === "running"
  const canSubmit = canEdit && !disabled && !running && code.trim() !== ""

  const submit = useCallback(() => {
    if (!canSubmit) return
    setSent({ language, lines: code.trimEnd().split("\n").length })
    onSubmit(code, language)
  }, [canSubmit, code, language, onSubmit])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit()
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault()
      submit()
      return
    }
    if (e.key === "Escape") {
      tabMovesFocus.current = true // Esc, then Tab leaves the editor (no keyboard trap)
      return
    }
    if (e.key !== "Tab" || tabMovesFocus.current || e.altKey || e.ctrlKey || e.metaKey) {
      tabMovesFocus.current = false
      return
    }
    e.preventDefault()
    const { selectionStart: start, selectionEnd: end, value } = el
    if (e.shiftKey) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1
      const spaces = value.slice(lineStart, lineStart + INDENT.length).match(/^ */)?.[0].length ?? 0
      if (!spaces) return
      el.setSelectionRange(lineStart, lineStart + spaces)
      if (!document.execCommand("delete")) el.setRangeText("", lineStart, lineStart + spaces, "end")
      el.setSelectionRange(Math.max(lineStart, start - spaces), Math.max(lineStart, end - spaces))
    } else if (!document.execCommand("insertText", false, INDENT)) {
      el.setRangeText(INDENT, start, end, "end") // execCommand keeps undo; this is the fallback
    }
    setCode(el.value)
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-3" aria-label="Code editor panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span id={`${uid}-language`} className="text-sm text-sub">
            Language
          </span>
          <Segmented
            name={`${uid}-language`}
            labelledBy={`${uid}-language`}
            size="sm"
            className="w-52"
            value={language}
            onChange={(next) => {
              setLanguage(next)
              write(LANG_KEY, next)
            }}
            options={[
              { value: "python", label: "Python 3" },
              { value: "cpp", label: "C++17" },
            ]}
          />
        </div>
        <span className="hidden text-xs text-sub pointer-fine:inline">
          Tab indents · Esc, Tab leaves · Ctrl+Enter submits
        </span>
      </div>

      <textarea
        ref={textareaRef}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={!canEdit}
        placeholder={language === "python" ? "# read input(), print the answer" : "// read stdin, print the answer"}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        className="min-h-72 flex-1 rounded-lg max-xl:resize-y xl:min-h-32 xl:resize-none border border-input-border bg-bg p-3 font-mono text-sm leading-6 text-text [tab-size:4] placeholder:text-sub focus:border-accent focus:outline-none disabled:opacity-60"
        aria-label="Code editor"
      />

      {out.open && (
        <Splitter
          orientation="horizontal"
          label="Resize the editor and the output"
          valueNow={out.height}
          valueMax={2000}
          valueText={out.height ? `Output ${out.height} pixels tall` : "Output as tall as its content"}
          onStart={() => (dragFrom.current = outRef.current?.offsetHeight ?? 120)}
          onDrag={(px) => resize(dragFrom.current - px)}
          onStep={(dir) => resize((outRef.current?.offsetHeight ?? 120) - dir * 24)}
          onReset={() => setOut({ open: true, height: 0 })}
          className="-my-2 flex"
        />
      )}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-expanded={out.open}
          aria-controls={`${uid}-output`}
          onClick={() => setOut({ ...out, open: !out.open })}
          className="inline-flex shrink-0 items-center gap-1 rounded-md py-0.5 pr-1.5 text-sm font-medium text-sub transition-colors hover:text-text"
        >
          <Icon name="chevronDown" className={`h-4 w-4 transition-transform duration-[350ms] ease-overshoot motion-reduce:transition-none ${out.open ? "" : "-rotate-90"}`} />
          Output
        </button>
        {!out.open && (() => {
          const s = summary(submitStatus, isSpectator, idleText)
          return <span role="status" className={`min-w-0 truncate text-xs ${s.tone}`}>{s.text}</span>
        })()}
      </div>
      {/* folds like the phone menu: the row goes 0fr to 1fr, the verdict fades up a beat later */}
      <div
        className={`-mt-1 grid shrink-0 transition-[grid-template-rows] duration-500 ease-unfold motion-reduce:transition-none ${out.open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        inert={!out.open}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            id={`${uid}-output`}
            ref={outRef}
            style={out.height ? { height: out.height } : undefined}
            className={`min-h-0 overflow-auto transition-[opacity,transform] duration-[450ms] ease-unfold motion-reduce:transition-none ${out.open ? "translate-y-0 opacity-100 delay-[80ms]" : "translate-y-2 opacity-0"}`}
          >
            <VerdictPanel status={submitStatus} isSpectator={isSpectator} sent={sent} idleText={idleText} />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Button type="submit" variant="primary" icon="play" disabled={!canSubmit} loading={running} aria-label="Submit code">
          {running ? "Running…" : "Submit"}
        </Button>
        {canEdit && disabledReason && <p className="text-center text-xs text-sub">{disabledReason}</p>}
      </div>
    </form>
  )
}
