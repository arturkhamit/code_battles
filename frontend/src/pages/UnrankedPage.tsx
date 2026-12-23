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
import { Fold } from "../components/ui/Fold"
import { FormSection } from "../components/ui/FormSection"
import { Icon } from "../components/ui/Icon"
import { LoadingButton } from "../components/ui/LoadingButton"
import { PhoneTabs } from "../components/ui/PhoneTabs"
import { PageHeader } from "../components/ui/PageHeader"
import { Segmented } from "../components/ui/Segmented"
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

// the quick picks; "Custom" takes any whole number of minutes the server accepts
const DURATION_PRESETS = ["5", "15", "30", "60"]
const DURATION_MIN = 5
const DURATION_MAX = 120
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
      <button type="button" onClick={onBrowse} className="self-stretch rounded-lg bg-bg p-4 text-left text-sm text-sub ring-1 ring-card-border ring-inset transition-colors hover:text-text hover:ring-input-border">
        No task chosen yet. Browse the catalog or roll a random one.
      </button>
    )
  }
  if (!chosen) return <Skeleton className="h-28 self-stretch rounded-lg" />
  if (!chosen.item) return <ErrorState message={chosen.error ?? "The task could not load."} />
  return (
    <div className="flex animate-appear flex-col gap-3 self-stretch rounded-lg bg-surface-2 p-3 sm:p-4" data-testid="chosen-task">
      <div className="flex flex-col gap-1.5">
        <TaskCardBody task={chosen.item} />
      </div>
      <Button size="sm" icon="eye" onClick={onRead} className="self-start">
        Read statement
      </Button>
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
  // its own flag: typing "60" into the custom field must not snap back to the 60 preset mid-typing
  const [customDuration, setCustomDuration] = useState(false)
  const [durationError, setDurationError] = useState<string[] | null>(null)
  const [maxParticipants, setMaxParticipants] = useState(MAX_PLAYERS)
  const [isPrivate, setIsPrivate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<ApiErrorState | null>(null)
  const [taskError, setTaskError] = useState<string[] | undefined>()
  const [picking, setPicking] = useState(false)
  const [startAt, setStartAt] = useState<"list" | "statement">("list")
  const [idOpen, setIdOpen] = useState(false)
  const [joinInput, setJoinInput] = useState("")
  const [tab, setTab] = useState<"create" | "join">("create")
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

  // throws on failure so the button shows "Try again"; the reason goes under the task
  const handleRandom = async () => {
    const r = await fetchRandomTask(filterQuery(params))
    if (r.ok) return chooseTask(r.data.id)
    setTaskError([r.error.status === 404 ? "No task matches the catalog filters. Reset them in Browse." : r.error.message])
    throw r.error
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
    const minutes = Number(duration)
    if (!Number.isInteger(minutes) || minutes < DURATION_MIN || minutes > DURATION_MAX) {
      setDurationError([`Enter a whole number of minutes from ${DURATION_MIN} to ${DURATION_MAX}.`])
      return
    }
    setCreating(true)
    setError(null)
    const result = await createBattle({
      task,
      type: battleType,
      duration: minutes,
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
  const custom = customDuration
  const durationErrors = durationError ?? fieldErrors.duration

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader title="Unranked battles" actions={<HowItWorks guide={guide} />}>
        Pick a task, set the rules and share the link. Your rating does not change.
      </PageHeader>
      <PhoneTabs name="unranked-tab" label="Create or join" value={tab} onChange={setTab} options={[{ value: "create", label: "Create a battle" }, { value: "join", label: "Join a battle" }]} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_minmax(20rem,24rem)]">
        <Card title="Create a battle" className={tab === "create" ? "" : "max-lg:hidden"}>
          <form onSubmit={handleCreate} className="flex flex-col gap-6" noValidate>
            <FormSection
              title="Task"
              tour="unranked-task"
              hint="Pick one from the catalog or roll a random one."
            >
              <div className="flex flex-wrap gap-2">
                  <Button icon="book" onClick={() => openPicker("list")}>
                    Browse
                  </Button>
                  <LoadingButton icon="shuffle" onAction={handleRandom} pendingLabel="Rolling…" successLabel="Rolled" title={filtered ? undefined : "Picks from any task"} aria-describedby={filtered ? "random-scope" : undefined}>
                    Random task
                  </LoadingButton>
              </div>
              <ChosenTask id={taskId} chosen={chosen} onBrowse={() => openPicker("list")} onRead={() => openPicker("statement")} />
              {filtered && (
                <p id="random-scope" className="animate-appear text-xs text-sub">
                  Random picks from {filterSummary(params)} (the catalog filters).{" "}
                  <button type="button" onClick={() => openPicker("list")} className="text-accent hover:underline">
                    Change
                  </button>
                </p>
              )}
              {idOpen ? (
                <div className="animate-appear">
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
                </div>
              ) : (
                <>
                  {taskErrors && (
                    <p className="text-xs font-medium text-error" role="alert">
                      {taskErrors.join(" ")}
                    </p>
                  )}
                  <button type="button" onClick={() => setIdOpen(true)} className="self-start rounded text-sm text-accent hover:underline pointer-coarse:py-2.5">
                    Enter task ID
                  </button>
                </>
              )}
            </FormSection>

            {/* one target for the three rule sections; the border-t is the divider the first one drops */}
            <div data-tour="unranked-rules" className="flex flex-col gap-6 border-t border-card-border pt-6">
            <FormSection
              title="Battle type"
              hint={TYPE_HINT[battleType]}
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
                    fit
                  />
                  {/* -mt/pt: the gap is part of what folds; -mx/px: room for the focus ring */}
                  <Fold open={battleType === "group"} className="-mx-1 -mt-3 -mb-1">
                    <div className="flex flex-col gap-1.5 px-1 pt-3 pb-1">
                      <span className="text-sm font-medium text-text">Players at most</span>
                      <Stepper label="players" unit="players" min={MIN_PLAYERS} max={MAX_PLAYERS} value={maxParticipants} onChange={setMaxParticipants} />
                      {fieldErrors.max_participants && (
                        <p className="text-xs font-medium text-error" role="alert">
                          {fieldErrors.max_participants.join(" ")}
                        </p>
                      )}
                    </div>
                  </Fold>
                </>
              )}
            />

            <FormSection
              title="Duration"
              hint="In minutes. The battle ends when time runs out."
              render={(headingId) => (
                <>
                  <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                  <Segmented
                    fit
                    name="duration"
                    labelledBy={headingId}
                    value={custom ? "custom" : duration}
                    onChange={(v) => {
                      setDurationError(null)
                      setCustomDuration(v === "custom")
                      if (v !== "custom") setDuration(v)
                    }}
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
                    <label className="flex animate-appear items-center gap-2 text-sm text-sub">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={DURATION_MIN}
                        max={DURATION_MAX}
                        step={1}
                        value={duration}
                        onChange={(e) => {
                          setDurationError(null)
                          setDuration(e.target.value)
                        }}
                        aria-label="Custom duration in minutes"
                        className={`${inputClass} num w-24`}
                        {...describedBy("duration", true, durationErrors)}
                      />
                      <span aria-hidden="true">min</span>
                    </label>
                  )}
                  </div>
                  {custom && (
                    <p id="duration-help" className="animate-appear text-xs text-sub">
                      Any whole number from {DURATION_MIN} to {DURATION_MAX}.
                    </p>
                  )}
                  {durationErrors && (
                    <p id="duration-error" className="text-xs font-medium text-error" role="alert">
                      {durationErrors.join(" ")}
                    </p>
                  )}
                </>
              )}
            />

            <FormSection
              title="Visibility"
              hint="A private battle is not listed in open lobbies. Only people with the invite link can join."
              render={(headingId) => (
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  role="switch"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  aria-describedby={`${headingId}-hint`}
                  className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-surface-3 transition-colors duration-150 before:absolute before:top-1 before:left-1 before:h-4 before:w-4 before:rounded-full before:bg-sub before:transition-transform before:duration-150 checked:bg-main checked:before:translate-x-5 checked:before:bg-bg hover:bg-surface-4 checked:hover:bg-main-hover"
                />
                <span className="flex items-center gap-1.5 text-sm font-medium text-text">
                  <Icon name="lock" className="h-3.5 w-3.5" />
                  Private
                </span>
              </label>
              )}
            />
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

        <div data-tour="unranked-join" className={`flex flex-col gap-4 ${tab === "join" ? "" : "max-lg:hidden"}`}>
          <Card order={1} title="Join a battle">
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
