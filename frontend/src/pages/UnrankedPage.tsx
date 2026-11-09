import { useEffect, useState, type FormEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { DebouncedInput } from "../components/catalog/DebouncedInput"
import { TaskPickerDialog } from "../components/catalog/TaskPickerDialog"
import { TaskCardBody } from "../components/catalog/TaskCard"
import { HowItWorks } from "../components/guide/HowItWorks"
import { ErrorBanner } from "../components/ErrorBanner"
import { OpenLobbies } from "../components/OpenLobbies"
import { Button } from "../components/ui/Button"
import { Card } from "../components/ui/Card"
import { ErrorState } from "../components/ui/ErrorState"
import { Field } from "../components/ui/Field"
import { FormSection } from "../components/ui/FormSection"
import { Icon } from "../components/ui/Icon"
import { PageHeader } from "../components/ui/PageHeader"
import { Segmented } from "../components/ui/Segmented"
import { Select } from "../components/ui/Select"
import { Skeleton } from "../components/ui/Skeleton"
import { Stepper } from "../components/ui/Stepper"
import { useGuide } from "../hooks/use-guide"
import { useCatalogParams } from "../hooks/use-catalog-params"
import { usePageTitle } from "../hooks/use-page-title"
import { createBattle, rememberBattle } from "../lib/battles"
import { activeFilterCount, csv, fetchRandomTask, fetchTaskItem, filterQuery } from "../lib/tasks"
import { describedBy, inputClass } from "../lib/ui"
import type { ApiErrorState, BattleType } from "../types/battle"
import type { TaskListItem } from "../types/task"

// the quick picks; "Custom" offers the rest of the values the server accepts
const DURATION_PRESETS = ["5", "15", "30", "60"]
const DURATION_CUSTOM = [10, 20, 45, 90, 120]
const MIN_PLAYERS = 2
const MAX_PLAYERS = 10
const TYPE_HINT: Record<BattleType, string> = {
  "1v1": "Exactly two players. The first to pass all tests wins.",
  group: "Two or more players race on the same task.",
}

/** "/join/CODE", "/battle/12?invite=CODE", "12" or a bare code -> where to go */
const joinTarget = (raw: string): string | null => {
  const text = raw.trim()
  if (!text) return null
  const battle = text.match(/\/battle\/(\d+)(\?.*)?$/)
  if (battle) return `/battle/${battle[1]}${battle[2] ?? ""}`
  const join = text.match(/\/join\/([^/?#\s]+)/)
  if (join) return `/join/${join[1]}`
  if (/^\d+$/.test(text)) return `/battle/${text}`
  return `/join/${encodeURIComponent(text)}`
}

const filterSummary = (params: URLSearchParams) => {
  const parts = [
    csv(params, "difficulty").join(" or "),
    csv(params, "tags").join(" + "),
    params.get("rating_min") || params.get("rating_max")
      ? `rating ${params.get("rating_min") ?? "…"}–${params.get("rating_max") ?? "…"}`
      : "",
    params.get("search") ? `“${params.get("search")}”` : "",
    csv(params, "source").join(", "),
  ].filter(Boolean)
  return parts.length ? parts.join(" · ") : "any task"
}

/** The catalog row of the chosen task, for its card and for the statement dialog. */
const useChosenItem = (id: number | null) => {
  const [loaded, setLoaded] = useState<{ id: number; item: TaskListItem | null; error: string | null } | null>(null)
  useEffect(() => {
    if (id === null) return
    let cancelled = false
    fetchTaskItem(id).then((r) => {
      if (!cancelled) setLoaded({ id, item: r.ok ? r.data : null, error: r.ok ? null : r.error.message })
    })
    return () => {
      cancelled = true
    }
  }, [id])
  return id !== null && loaded?.id === id ? loaded : null
}

const ChosenTask = ({ id, chosen, onBrowse, onRead }: { id: number | null; chosen: ReturnType<typeof useChosenItem>; onBrowse: () => void; onRead: () => void }) => {
  if (id === null) {
    return (
      <button type="button" onClick={onBrowse} className="rounded-lg border border-dashed border-input-border p-4 text-left text-sm text-sub transition-colors hover:border-sub hover:text-text">
        No task chosen yet. Browse the catalog or roll a random one.
      </button>
    )
  }
  if (!chosen) return <Skeleton className="h-28 rounded-lg" />
  if (!chosen.item) return <ErrorState message={chosen.error ?? "The task could not load."} />
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface-2 p-3 sm:p-4" data-testid="chosen-task">
      <div className="flex flex-col gap-1.5">
        <TaskCardBody task={chosen.item} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="eye" onClick={onRead}>
          Read statement
        </Button>
        <Button size="sm" variant="ghost" onClick={onBrowse}>
          Change task
        </Button>
      </div>
    </div>
  )
}

export const UnrankedPage = () => {
  usePageTitle("Unranked battles")
  const navigate = useNavigate()
  const location = useLocation()
  const { params, update, taskId: urlTask } = useCatalogParams()
  const stateTask = (location.state as { taskId?: number } | null)?.taskId ?? null
  const taskId = urlTask ?? stateTask

  const [battleType, setBattleType] = useState<BattleType>("1v1")
  const [duration, setDuration] = useState("15")
  const [maxParticipants, setMaxParticipants] = useState(MAX_PLAYERS)
  const [isPrivate, setIsPrivate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<ApiErrorState | null>(null)
  const [taskError, setTaskError] = useState<string[] | undefined>()
  const [picking, setPicking] = useState(false)
  const [startAt, setStartAt] = useState<"list" | "statement">("list")
  const [rolling, setRolling] = useState(false)
  const [idOpen, setIdOpen] = useState(false)
  const [joinInput, setJoinInput] = useState("")
  const filtered = activeFilterCount(params) > 0
  const chosen = useChosenItem(taskId)
  const guide = useGuide("unranked", { ready: true })

  const openPicker = (at: "list" | "statement") => {
    setStartAt(at)
    setPicking(true)
  }

  const chooseTask = (id: number | null) => {
    setTaskError(undefined)
    update({ task: id ? String(id) : null })
  }

  const handleRandom = async () => {
    setRolling(true)
    const r = await fetchRandomTask(filterQuery(params))
    setRolling(false)
    if (r.ok) chooseTask(r.data.id)
    else setTaskError([r.error.status === 404 ? "No task matches the catalog filters. Reset them in Browse." : r.error.message])
  }

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (creating) return
    // the typed id may still be in the debounce: read the field itself (absent while the field is closed)
    const task = Number(new FormData(e.currentTarget).get("task") ?? taskId)
    if (!Number.isInteger(task) || task < 1) {
      setTaskError(["Enter a task number or pick one from the catalog."])
      setIdOpen(true)
      return
    }
    setCreating(true)
    setError(null)
    const result = await createBattle({
      task,
      type: battleType,
      duration: Number(duration),
      max_participants: battleType === "group" ? maxParticipants : undefined,
      is_private: isPrivate,
      ranked: false,
    })
    setCreating(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const b = result.data
    rememberBattle(b.id, { invite: b.invite_code, task: b.task, type: b.type })
    navigate(`/battle/${b.id}`)
  }

  const handleJoin = (e: FormEvent) => {
    e.preventDefault()
    const target = joinTarget(joinInput)
    if (target) navigate(target)
  }

  const fieldErrors = error?.fieldErrors ?? {}
  const taskErrors = taskError ?? fieldErrors.task
  const otherErrors = error && Object.keys(fieldErrors).some((k) => !["task", "duration", "max_participants"].includes(k))
  const custom = !DURATION_PRESETS.includes(duration)

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader title="Unranked battles" actions={<HowItWorks guide={guide} />}>
        Pick a task, set the rules and share the link. Your rating does not change.
      </PageHeader>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_minmax(20rem,24rem)]">
        <Card title="Create a battle">
          <form onSubmit={handleCreate} className="flex flex-col gap-6" noValidate>
            <FormSection
              title="Task"
              tour="unranked-task"
              aside={
                <div className="flex gap-2">
                  <Button icon="book" onClick={() => openPicker("list")}>
                    Browse
                  </Button>
                  <Button icon="shuffle" loading={rolling} onClick={handleRandom} title={filtered ? undefined : "Picks from any task"} aria-describedby={filtered ? "random-scope" : undefined}>
                    {rolling ? "Rolling…" : "Random task"}
                  </Button>
                </div>
              }
            >
              <ChosenTask id={taskId} chosen={chosen} onBrowse={() => openPicker("list")} onRead={() => openPicker("statement")} />
              {filtered && (
                <p id="random-scope" className="text-xs text-sub">
                  Random picks from {filterSummary(params)} (the catalog filters).{" "}
                  <button type="button" onClick={() => openPicker("list")} className="text-accent hover:underline">
                    Change
                  </button>
                </p>
              )}
              {idOpen ? (
                <Field id="task" label="Task ID" errors={taskErrors} help="Or type the task number.">
                  <DebouncedInput
                    name="task"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={taskId ? String(taskId) : ""}
                    onCommit={(v) => chooseTask(Number(v) > 0 ? Number(v) : null)}
                    className={`${inputClass} max-w-40`}
                    autoFocus={idOpen}
                    {...describedBy("task", true, taskErrors)}
                  />
                </Field>
              ) : (
                <>
                  {taskErrors && (
                    <p className="text-xs font-medium text-error" role="alert">
                      {taskErrors.join(" ")}
                    </p>
                  )}
                  <button type="button" onClick={() => setIdOpen(true)} className="self-start rounded text-sm text-accent hover:underline">
                    Enter task ID
                  </button>
                </>
              )}
            </FormSection>

            {/* one target for the three rule sections; the border-t is the divider the first one drops */}
            <div data-tour="unranked-rules" className="flex flex-col gap-6 border-t border-card-border pt-6">
            <FormSection
              title="Battle type"
              render={(headingId) => (
                <>
                  <Segmented
                    name="type"
                    labelledBy={headingId}
                    value={battleType}
                    onChange={setBattleType}
                    options={[
                      { value: "1v1", label: "1v1 duel" },
                      { value: "group", label: "Group" },
                    ]}
                  />
                  <p className="text-xs text-sub">{TYPE_HINT[battleType]}</p>
                  {battleType === "group" && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-text">Players at most</span>
                      <Stepper label="players" unit="players" min={MIN_PLAYERS} max={MAX_PLAYERS} value={maxParticipants} onChange={setMaxParticipants} />
                      {fieldErrors.max_participants && (
                        <p className="text-xs font-medium text-error" role="alert">
                          {fieldErrors.max_participants.join(" ")}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            />

            <FormSection
              title="Duration"
              aside={<span className="text-xs text-sub">minutes</span>}
              render={(headingId) => (
                <>
                  <Segmented
                    name="duration"
                    labelledBy={headingId}
                    value={custom ? "custom" : duration}
                    onChange={(v) => setDuration(v === "custom" ? String(DURATION_CUSTOM[2]) : v)}
                    options={[...DURATION_PRESETS.map((m) => ({
                        value: m,
                        label: (
                          <>
                            {m}
                            <span className="sr-only"> minutes</span>
                          </>
                        ),
                      })), { value: "custom", label: "Custom" }]}
                  />
                  {custom && (
                    <Select
                      aria-label="Custom duration"
                      value={duration}
                      onChange={setDuration}
                      options={DURATION_CUSTOM.map((m) => ({ value: String(m), label: `${m} minutes` }))}
                      className="max-w-48"
                      {...describedBy("duration", false, fieldErrors.duration)}
                    />
                  )}
                  {fieldErrors.duration && (
                    <p id="duration-error" className="text-xs font-medium text-error" role="alert">
                      {fieldErrors.duration.join(" ")}
                    </p>
                  )}
                </>
              )}
            />

            <FormSection title="Visibility">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-text">
                    <Icon name="lock" className="h-3.5 w-3.5" />
                    Private
                  </span>
                  <span id="private-help" className="block text-xs text-sub">
                    Not listed in open lobbies. Only people with the invite link can join.
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  aria-describedby="private-help"
                  className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full border border-input-border bg-input-bg transition-colors duration-150 before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-sub before:transition-transform before:duration-150 checked:border-accent checked:bg-accent/30 checked:before:translate-x-5 checked:before:bg-accent hover:border-sub"
                />
              </label>
            </FormSection>
            </div>

            {error && (otherErrors || !Object.keys(fieldErrors).length) && <ErrorBanner error={error} onDismiss={() => setError(null)} />}

            <div className="flex flex-col gap-3 border-t border-card-border pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-sub">You start the battle when everyone is in.</p>
              <Button data-tour="unranked-create" type="submit" variant="primary" icon="play" loading={creating} aria-label="Create battle" className="w-full sm:w-auto">
                {creating ? "Creating…" : "Create battle"}
              </Button>
            </div>
          </form>
        </Card>

        <div data-tour="unranked-join" className="flex flex-col gap-4">
          <Card title="Join a battle">
            <form onSubmit={handleJoin} className="flex gap-2">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Battle ID, invite code or link"
                className={inputClass}
                aria-label="Battle ID, invite code or link"
                autoCapitalize="off"
                autoCorrect="off"
              />
              <Button type="submit" disabled={!joinInput.trim()}>
                Join
              </Button>
            </form>
          </Card>
          <OpenLobbies />
        </div>
      </div>

      {guide.tour}
      <TaskPickerDialog
        open={picking}
        initialId={taskId}
        picked={chosen?.item ?? null}
        startAt={startAt}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          chooseTask(id)
          setPicking(false)
        }}
      />
    </div>
  )
}
