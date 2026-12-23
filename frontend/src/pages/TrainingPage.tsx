import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { flushSync } from "react-dom"
import { useNavigate } from "react-router-dom"
import { CodePanel } from "../components/CodePanel"
import { TaskCatalog } from "../components/catalog/TaskCatalog"
import { Panes, Splitter } from "../components/ui/Splitter"
import { FloatingCard } from "../components/layout/FloatingCard"
import { TaskPanel } from "../components/TaskPanel"
import { HowItWorks } from "../components/guide/HowItWorks"
import { Button } from "../components/ui/Button"
import { PhoneTabs } from "../components/ui/PhoneTabs"
import { EmptyState } from "../components/ui/EmptyState"
import { useGuide } from "../hooks/use-guide"
import { useCatalogParams } from "../hooks/use-catalog-params"
import { useMediaQuery } from "../hooks/use-media-query"
import { usePageTitle } from "../hooks/use-page-title"
import { throttledMessage } from "../lib/api"
import { fetchTaskInfo, fetchTaskItem } from "../lib/tasks"
import { authFetch } from "../lib/token-store"
import { verdictStatus } from "../lib/verdict"
import { CONFIG } from "../config"
import type { Language, SubmitStatus } from "../types/battle"
import type { TaskInfo, TaskListItem } from "../types/task"
import type { ExecutionResult } from "../types/ws"

const CATALOG_KEY = "cb_catalog_w"
/** the catalog's default width (22rem) is also its widest */
const CATALOG_MAX = 352

type Loaded<T> = { id: number; data: T | null; error: string | null }

/** The statement and catalog row of one task, refetched when the id changes. */
const useTask = (id: number | null, rows: TaskListItem[]) => {
  const [info, setInfo] = useState<Loaded<TaskInfo> | null>(null)
  const [row, setRow] = useState<TaskListItem | null>(null)
  useEffect(() => {
    if (id === null) return
    let cancelled = false
    fetchTaskInfo(id).then((r) => {
      if (!cancelled) setInfo({ id, data: r.ok ? r.data : null, error: r.ok ? null : r.error.message })
    })
    return () => {
      cancelled = true
    }
  }, [id])
  const known = rows.find((t) => t.id === id) ?? null
  useEffect(() => {
    if (id === null || known) return
    let cancelled = false
    fetchTaskItem(id).then((r) => !cancelled && r.ok && setRow(r.data)) // a shared link: not in the list yet
    return () => {
      cancelled = true
    }
  }, [id, known])
  const current = info?.id === id ? info : null
  return { task: current?.data ?? null, error: current?.error ?? null, item: known ?? (row?.id === id ? row : null) }
}

export const TrainingPage = () => {
  const navigate = useNavigate()
  const { update, taskId } = useCatalogParams()
  const [rows, setRows] = useState<TaskListItem[]>([])
  // the first task stands in on wide screens until one is chosen; phones show the list instead
  // (and highlight nothing in it)
  const wide = useMediaQuery("(min-width: 1024px)")
  // the drag handle and the hidden list exist only from xl; below it the list is always usable
  const xl = useMediaQuery("(min-width: 1280px)")
  const selectedId = taskId ?? (wide ? rows[0]?.id : null) ?? null
  const { task, error, item } = useTask(selectedId, rows)
  const [submit, setSubmit] = useState<{ id: number | null; status: SubmitStatus }>({ id: null, status: { kind: "none" } })
  const [cooldown, setCooldown] = useState(0)
  const editorRef = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<"task" | "code">("task")
  const pick = (next: "task" | "code") => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }
  // ready: the catalog is in and the chosen task has loaded (its "Pick for battle" button is a target)
  const guide = useGuide("training", { ready: rows.length > 0 && (selectedId === null || task !== null || error !== null) })
  usePageTitle(task && taskId ? task.name : "Training")

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const handleSelect = useCallback(
    (id: number, row: TaskListItem) => {
      setRows((r) => (r.some((t) => t.id === id) ? r : [row, ...r]))
      update({ task: String(id) }, true)
      setTab("task")
      if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 })
    },
    [update],
  )

  const handleSubmit = useCallback(
    async (code: string, language: Language) => {
      if (selectedId === null) return
      setSubmit({ id: selectedId, status: { kind: "running" } })
      const result = await authFetch<ExecutionResult>(`${CONFIG.FASTAPI_URL}/api/tasks/${selectedId}/submit`, {
        method: "POST",
        body: JSON.stringify({ language, code }),
      })
      if (!result.ok) {
        if (result.error.status === 429) setCooldown(result.error.retryAfter ?? 1)
        setSubmit({ id: selectedId, status: { kind: "error", message: result.error.message } })
        return
      }
      setSubmit({ id: selectedId, status: verdictStatus(result.data) })
    },
    [selectedId],
  )

  const status: SubmitStatus = submit.id === selectedId ? submit.status : { kind: "none" }
  const shownStatus: SubmitStatus =
    cooldown > 0 && status.kind === "error" ? { kind: "error", message: throttledMessage(cooldown) } : status
  const solve = () => {
    if (!wide) flushSync(() => pick("code")) // the hidden editor cannot take the focus
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    editorRef.current?.querySelector<HTMLElement>("[role=textbox], textarea")?.focus({ preventScroll: true })
  }

  const [catalogW, setCatalogW] = useState(() => {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(CATALOG_KEY)
    } catch {
      // storage blocked: start from the default width
    }
    const v = raw === null || raw.trim() === "" ? NaN : Number(raw)
    return Number.isFinite(v) && v >= 0 && v <= CATALOG_MAX ? v : CATALOG_MAX
  })
  const catalogFrom = useRef(0)
  /** 0..22rem; a sliver under 48px is no use, so it snaps shut */
  const setCatalog = (w: number) => {
    const next = w < 48 ? 0 : Math.min(CATALOG_MAX, Math.round(w))
    setCatalogW(next)
    try {
      localStorage.setItem(CATALOG_KEY, String(next))
    } catch {
      // storage blocked: the width lasts for this visit
    }
  }

  return (
    <div
      className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(18rem,22rem)_1fr] xl:min-h-[30rem] xl:grid-cols-[var(--catalog)_1rem_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:gap-0"
      style={{ "--catalog": `${catalogW}px` } as CSSProperties}
    >
      <h1 className="sr-only">Training</h1>
      {/* from xl the catalog keeps its width and slides under the edge as its column narrows; it never grows past it */}
      <div className="contents xl:flex xl:min-h-0 xl:overflow-hidden" inert={xl && catalogW === 0 ? true : undefined}>
      <FloatingCard
        title="Problems"
        aside={<HowItWorks guide={guide} />}
        className={`min-h-[70dvh] lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:min-h-0 xl:relative xl:top-auto xl:h-auto xl:w-[22rem] xl:shrink-0 ${taskId ? "max-lg:hidden" : ""}`}
      >
        <TaskCatalog selectedId={selectedId} onSelect={handleSelect} onFirstPage={setRows} />
      </FloatingCard>
      </div>
      <Splitter
        orientation="vertical"
        label="Resize the problem list"
        valueNow={(catalogW / CATALOG_MAX) * 100}
        valueText={catalogW === 0 ? "Problem list hidden" : undefined}
        onStart={() => (catalogFrom.current = catalogW)}
        onDrag={(px) => setCatalog(catalogFrom.current + px)}
        onStep={(dir) => setCatalog(catalogW + dir * 32)}
        onReset={() => setCatalog(CATALOG_MAX)}
        className="hidden xl:flex"
      />

      {taskId && (
        <div className="contents lg:hidden">
          <Button variant="ghost" icon="back" onClick={() => update({ task: null })} className="-mx-2 -mb-3 justify-self-start px-2">
            All problems
          </Button>
          <PhoneTabs name="training-tab" label="Show" value={tab} onChange={pick} options={[{ value: "task", label: "Task" }, { value: "code", label: "Code" }]} />
        </div>
      )}
      <Panes id="training" initial={[42, 58]} min={[25, 35]} labels={["the problem", "your solution"]} className={`grid min-h-0 min-w-0 grid-cols-1 gap-4 ${taskId ? "" : "max-lg:hidden"}`}>
        <FloatingCard order={1} aria-label="Problem statement" className={`min-h-0 ${tab === "task" ? "" : "max-lg:hidden"}`}>
          {selectedId === null && !error ? (
            <EmptyState title="Choose a problem from the list." />
          ) : (
            <TaskPanel
              task={task}
              item={item}
              phase="active"
              error={error}
              actions={
                task && (
                  <>
                    <Button variant="primary" onClick={solve} className="xl:hidden">
                      Solve
                    </Button>
                    <Button data-tour="training-battle" icon="lightning" onClick={() => navigate(`/unranked?task=${task.id}`)}>
                      Pick for battle
                    </Button>
                  </>
                )
              }
            />
          )}
        </FloatingCard>

        <FloatingCard order={2} data-tour="training-editor" title="Your solution" className={`min-h-[28rem] xl:min-h-0 ${tab === "code" ? "" : "max-lg:hidden"}`}>
          <CodePanel
            key={selectedId ?? "none"}
            phase="active"
            isSpectator={false}
            submitStatus={shownStatus}
            onSubmit={handleSubmit}
            disabled={selectedId === null || cooldown > 0}
            disabledReason={cooldown > 0 ? `You can submit again in ${cooldown} s.` : undefined}
            draftKey={selectedId ? `cb_draft_${selectedId}` : undefined}
            editorRef={editorRef}
          />
        </FloatingCard>
      </Panes>
      {guide.tour}
    </div>
  )
}
