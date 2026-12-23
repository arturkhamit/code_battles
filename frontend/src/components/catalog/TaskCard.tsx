import { formatMemory, formatTimeLimit } from "../../lib/tasks"
import type { TaskListItem } from "../../types/task"
import { MathText } from "../statement/MathText"
import { DifficultyBadge } from "../ui/DifficultyBadge"
import { Skeleton } from "../ui/Skeleton"

/** What a task row shows: number, name, excerpt, difficulty, tags, limits. */
export const TaskCardBody = ({ task }: { task: TaskListItem }) => {
  const limits = [formatTimeLimit(task.time_limit_ms), formatMemory(task.memory_limit_mb)].filter(Boolean).join(" · ")
  return (
    <>
      <span className="flex w-full items-start gap-2">
        <span className="num pt-px text-xs text-sub">{task.id}</span>
        <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere] text-text">{task.name}</span>
      </span>
      {task.excerpt && <span className="line-clamp-2 text-xs leading-relaxed text-sub"><MathText links={false}>{task.excerpt}</MathText></span>}
      <span className="flex w-full items-center gap-2 text-xs text-sub">
        <DifficultyBadge label={task.difficulty_label} rating={task.cf_rating} />
        {/* one row high: a tag that does not fit wraps out of sight, so every card is the same height */}
        <span className="flex h-6 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-2 overflow-hidden">
          {task.cf_tags.map((tag) => (
            <span key={tag} className="max-w-full truncate rounded bg-input-bg px-1.5 py-0.5">
              {tag}
            </span>
          ))}
        </span>
        {limits && <span className="num whitespace-nowrap">{limits}</span>}
      </span>
    </>
  )
}

/** A catalog row. Its text starts with the task number (e2e and screen readers read it first). */
export const TaskCard = ({ task, selected, onSelect }: { task: TaskListItem; selected: boolean; onSelect: (id: number, task: TaskListItem) => void }) => (
  <button
    type="button"
    onClick={() => onSelect(task.id, task)}
    aria-current={selected ? "true" : undefined}
    className={`flex w-full flex-col gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
      selected ? "border-accent/60 bg-bg" : "border-transparent hover:border-input-border hover:bg-bg/60"
    }`}
  >
    <TaskCardBody task={task} />
    <span className="sr-only">Open the statement</span>
  </button>
)

export const TaskCardSkeleton = () => (
  <div className="flex flex-col gap-2 px-3 py-3" aria-hidden="true">
    <Skeleton className="h-4 w-3/4" />
    <Skeleton className="h-3 w-full" />
    <Skeleton className="h-3 w-1/2" />
  </div>
)
