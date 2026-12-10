import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { CodePanel } from "../components/CodePanel"
import { TaskCatalog } from "../components/catalog/TaskCatalog"
import { Panes } from "../components/ui/Splitter"
import { FloatingCard } from "../components/layout/FloatingCard"
import { TaskPanel } from "../components/TaskPanel"
import { HowItWorks } from "../components/guide/HowItWorks"
import { Button } from "../components/ui/Button"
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
  const selectedId = taskId ?? (wide ? rows[0]?.id : null) ?? null
  const { task, error, item } = useTask(selectedId, rows)
  const [submit, setSubmit] = useState<{ id: number | null; status: SubmitStatus }>({ id: null, status: { kind: "none" } })
  const [cooldown, setCooldown] = useState(0)
  const editorRef = useRef<HTMLTextAreaElement>(null)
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
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    editorRef.current?.focus({ preventScroll: true })
  }

  return (
    <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(18rem,22rem)_1fr] xl:min-h-[30rem] xl:grid-rows-[minmax(0,1fr)]">
      <h1 className="sr-only">Training</h1>
      <FloatingCard
        title="Problems"
        aside={<HowItWorks guide={guide} />}
        className={`min-h-[70dvh] lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:min-h-0 xl:relative xl:top-auto xl:h-auto ${taskId ? "max-lg:hidden" : ""}`}
      >
        <TaskCatalog selectedId={selectedId} onSelect={handleSelect} onFirstPage={setRows} />
      </FloatingCard>

      <Panes id="training" initial={[42, 58]} min={[25, 35]} labels={["the problem", "your solution"]} className={`grid min-h-0 min-w-0 grid-cols-1 gap-4 ${taskId ? "" : "max-lg:hidden"}`}>
        <FloatingCard aria-label="Problem statement" className="min-h-0">
          <Button variant="ghost" icon="back" onClick={() => update({ task: null })} className="-ml-2 mb-2 self-start px-2 lg:hidden">
            All problems
          </Button>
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

        <FloatingCard title="Your solution" className="min-h-[28rem] xl:min-h-0">
          <CodePanel
            key={selectedId ?? "none"}
            phase="active"
            isSpectator={false}
            submitStatus={shownStatus}
            onSubmit={handleSubmit}
            disabled={selectedId === null || cooldown > 0}
            disabledReason={cooldown > 0 ? `You can submit again in ${cooldown} s.` : undefined}
            draftKey={selectedId ? `cb_draft_${selectedId}` : undefined}
            textareaRef={editorRef}
          />
        </FloatingCard>
      </Panes>
      {guide.tour}
    </div>
  )
}
