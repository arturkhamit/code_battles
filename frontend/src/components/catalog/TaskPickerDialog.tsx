import { useEffect, useRef, useState } from "react"
import { fetchTaskInfo } from "../../lib/tasks"
import type { TaskInfo, TaskListItem } from "../../types/task"
import { TaskPanel } from "../TaskPanel"
import { Button } from "../ui/Button"
import { EmptyState } from "../ui/EmptyState"
import { Icon } from "../ui/Icon"
import { TaskCatalog } from "./TaskCatalog"

type Props = {
  open: boolean
  /** the task to show when the dialog opens (the one already chosen) */
  initialId: number | null
  /** its catalog row, when the caller has it: difficulty and tags next to the statement */
  picked?: TaskListItem | null
  /** phones show one pane at a time: "statement" opens on the chosen task, "list" on the catalog */
  startAt?: "list" | "statement"
  onClose: () => void
  onPick: (id: number) => void
}

/** how long a dialog takes to fade out, see globals.css */
const CLOSE_MS = 450

/** The catalog in a modal: browse on the left, read the statement on the right, pick. */
export const TaskPickerDialog = ({ open, initialId, picked: initialItem = null, startAt = "list", onClose, onPick }: Props) => {
  const ref = useRef<HTMLDialogElement>(null)
  const [previewId, setPreviewId] = useState<number | null>(initialId)
  const [picked, setPicked] = useState<TaskListItem | null>(initialItem)
  const [showList, setShowList] = useState(startAt === "list" || initialId === null)
  // the content leaves after the closing animation, not at its start
  const [closing, setClosing] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    // the dialog stays mounted: every opening starts from what the page has chosen now, not from the first render
    setWasOpen(open)
    setClosing(!open)
    if (open) {
      setPreviewId(initialId)
      setPicked(initialItem)
      setShowList(startAt === "list" || initialId === null)
    }
  }
  const [info, setInfo] = useState<{ id: number; task: TaskInfo | null; error: string | null } | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => setClosing(false), CLOSE_MS)
    return () => clearTimeout(t)
  }, [closing])

  useEffect(() => {
    if (!open || previewId === null) return
    let cancelled = false
    fetchTaskInfo(previewId).then((r) => {
      if (!cancelled) setInfo({ id: previewId, task: r.ok ? r.data : null, error: r.ok ? null : r.error.message })
    })
    return () => {
      cancelled = true
    }
  }, [open, previewId])

  const current = info?.id === previewId ? info : null
  const item = picked?.id === previewId ? picked : null

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="picker-title"
      className="m-auto h-dvh max-h-dvh w-full max-w-none overflow-hidden overscroll-contain bg-bg p-0 text-text sm:h-[min(52rem,92dvh)] sm:w-[min(72rem,94vw)] sm:rounded-xl sm:border sm:border-card-border"
    >
      {(open || closing) && (
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-card-border px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <h2 id="picker-title" className="text-lg font-semibold">
              Choose a task
            </h2>
            <Button variant="ghost" onClick={onClose} className="px-2" aria-label="Close">
              <Icon name="x" className="h-5 w-5" />
            </Button>
          </header>
          <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(18rem,24rem)_1fr]">
            <div className={`flex min-h-0 flex-col p-4 md:border-r md:border-card-border ${showList ? "" : "max-md:hidden"}`}>
              <TaskCatalog
                selectedId={previewId}
                onSelect={(id, task) => {
                  setPreviewId(id)
                  setPicked(task)
                  setShowList(false)
                }}
              />
            </div>
            <div className={`flex min-h-0 flex-col gap-3 p-4 ${showList ? "max-md:hidden" : ""}`}>
              <Button variant="ghost" icon="back" onClick={() => setShowList(true)} className="-ml-2 self-start px-2 md:hidden">
                All tasks
              </Button>
              {previewId === null ? (
                <EmptyState title="Choose a task to read its statement." />
              ) : (
                <TaskPanel
                  task={current?.task ?? null}
                  item={item}
                  phase="active"
                  error={current?.error}
                  actions={
                    current?.task && (
                      <Button variant="primary" onClick={() => onPick(previewId)}>
                        Pick for battle
                      </Button>
                    )
                  }
                />
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
