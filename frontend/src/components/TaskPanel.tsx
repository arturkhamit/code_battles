import type { ReactNode, UIEvent } from "react"
import { stripSamples } from "../lib/statement"
import { formatMemory, formatTimeLimit, memoryMb, timeLimitMs } from "../lib/tasks"
import type { BattlePhase } from "../types/battle"
import type { TaskInfo, TaskListItem } from "../types/task"
import { SectionCard } from "./statement/SectionCard"
import { Statement } from "./statement/Statement"
import { DifficultyBadge } from "./ui/DifficultyBadge"
import { ErrorState } from "./ui/ErrorState"
import { Icon } from "./ui/Icon"
import { Skeleton } from "./ui/Skeleton"
import { Words } from "./ui/Words"

type TaskPanelProps = {
  task: TaskInfo | null
  /** the catalog row, when known: difficulty, rating, tags */
  item?: TaskListItem | null
  phase: BattlePhase
  error?: string | null
  /** a ranked battle that waits for its players: the server names no task yet */
  secret?: boolean
  actions?: ReactNode
}

const TaskSkeleton = () => (
  <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading the task">
    <Skeleton className="h-6 w-2/3" />
    <Skeleton className="h-4 w-1/3" />
    {["w-full", "w-11/12", "w-10/12", "w-9/12", "w-8/12"].map((w) => (
      <Skeleton key={w} className={`h-4 ${w}`} />
    ))}
  </div>
)

// the scrollbar is seen only while the statement scrolls (.quiet-scroll in globals.css)
const scrollTimers = new WeakMap<HTMLElement, number>()
const showScrollbar = ({ currentTarget: el }: UIEvent<HTMLElement>) => {
  window.clearTimeout(scrollTimers.get(el))
  el.dataset.scrolling = ""
  scrollTimers.set(el, window.setTimeout(() => delete el.dataset.scrolling, 700))
}

export const TaskPanel = ({ task, item, phase, error, secret, actions }: TaskPanelProps) => {
  if (!task) {
    return (
      <div className="flex min-h-0 flex-1 flex-col" aria-label="Task panel">
        {error ? (
          <ErrorState message={error} />
        ) : phase === "closed" ? (
          <p className="text-sm text-sub">Not connected to the battle.</p>
        ) : phase === "connecting" ? (
          <p className="text-sm text-sub">Connecting to the battle…</p>
        ) : secret ? (
          <p className="text-sm text-sub">The problem opens for everyone at once, when the battle starts.</p>
        ) : (
          <TaskSkeleton />
        )}
      </div>
    )
  }

  const inputs = task.public_tests?.input ?? []
  const outputs = task.public_tests?.output ?? []
  const time = formatTimeLimit(timeLimitMs(task.time_limit))
  const memory = formatMemory(memoryMb(task.memory_limit_bytes))

  return (
    <article className="quiet-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" aria-label="Task panel" onScroll={showScrollbar}>
      <header className="block-in flex flex-col gap-2">
        <h2 className="text-lg leading-snug font-semibold break-words text-text">
          <span className="num mr-2 font-medium text-sub">{task.id}</span>
          <Words key={task.id}>{task.name}</Words>
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sub">
          {item && <DifficultyBadge label={item.difficulty_label} rating={item.cf_rating} />}
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" className="h-3.5 w-3.5" />
            {time ?? "No time limit"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="chip" className="h-3.5 w-3.5" />
            {memory ?? "No memory limit"}
          </span>
          {item?.source_label && <span>{item.source_label}</span>}
        </div>
        {item && item.cf_tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
            {item.cf_tags.map((tag) => (
              <li key={tag} className="rounded bg-input-bg px-2 py-0.5 text-xs whitespace-nowrap text-sub">
                {tag}
              </li>
            ))}
          </ul>
        )}
        {actions && <div className="mt-1 flex flex-wrap gap-2">{actions}</div>}
      </header>

      <Statement key={task.id} text={stripSamples(task.description, inputs.length > 0)} />

      <SectionCard title="Sample tests" index={8}>
        {inputs.length === 0 && <p className="text-sm text-sub">This task has no public examples.</p>}
        {inputs.map((input, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-2">
            <div className="min-w-0 rounded-md border border-card-border bg-bg p-3">
              <div className="text-xs font-medium text-sub">Input {inputs.length > 1 ? i + 1 : ""}</div>
              <pre className="mt-1 max-h-60 overflow-auto font-mono text-sm whitespace-pre text-text">{input}</pre>
            </div>
            {outputs[i] !== undefined && (
              <div className="min-w-0 rounded-md border border-card-border bg-bg p-3">
                <div className="text-xs font-medium text-sub">Expected output</div>
                <pre className="mt-1 max-h-60 overflow-auto font-mono text-sm whitespace-pre text-main">{outputs[i]}</pre>
              </div>
            )}
          </div>
        ))}
      </SectionCard>
    </article>
  )
}
