import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import type { BattlePhase, Language, SubmitStatus } from "../types/battle"
import { Button } from "./ui/Button"
import { Fold } from "./ui/Fold"
import { Icon } from "./ui/Icon"
import { Segmented } from "./ui/Segmented"
import { Splitter } from "./ui/Splitter"
import { VerdictPanel, type Sent } from "./VerdictPanel"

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

/** one line for the folded output, so a verdict is never hidden entirely */
const summary = (status: SubmitStatus, isSpectator: boolean, idleText: string): { text: string; tone: string } => {
  if (isSpectator) return { text: "Spectating", tone: "text-sub" }
  if (status.kind === "running") return { text: "Judging your code…", tone: "text-yellow" }
  if (status.kind === "accepted") return { text: status.message, tone: "text-main" }
  if (status.kind === "wrong" || status.kind === "error") return { text: status.message, tone: "text-error" }
  return { text: idleText, tone: "text-sub" }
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
      <Fold open={out.open} className="-mt-1 shrink-0">
        <div id={`${uid}-output`} ref={outRef} style={out.height ? { height: out.height } : undefined} className="overflow-auto">
          <VerdictPanel status={submitStatus} isSpectator={isSpectator} sent={sent} idleText={idleText} />
        </div>
      </Fold>

      <div className="flex flex-col gap-1">
        <Button type="submit" variant="primary" icon="play" disabled={!canSubmit} loading={running} aria-label="Submit code">
          {running ? "Running…" : "Submit"}
        </Button>
        {canEdit && disabledReason && <p className="text-center text-xs text-sub">{disabledReason}</p>}
      </div>
    </form>
  )
}
