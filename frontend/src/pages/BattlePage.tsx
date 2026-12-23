import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { CodePanel } from "../components/CodePanel"
import { ErrorBanner } from "../components/ErrorBanner"
import { Panes } from "../components/ui/Splitter"
import { FloatingCard } from "../components/layout/FloatingCard"
import { LogPanel } from "../components/LogPanel"
import { TaskPanel } from "../components/TaskPanel"
import { Badge, type BadgeTone } from "../components/ui/Badge"
import { Button } from "../components/ui/Button"
import { Card, type CardVariant } from "../components/ui/Card"
import { Icon, type IconName } from "../components/ui/Icon"
import { PhoneTabs } from "../components/ui/PhoneTabs"
import { Skeleton } from "../components/ui/Skeleton"
import { Timer } from "../components/ui/Timer"
import { RankedActions, RankedResult } from "../components/rating/RankedResult"
import { useAuthContext } from "../hooks/auth-context"
import { useMyRating } from "../hooks/my-rating-context"
import { useBattle } from "../hooks/use-battle"
import { useMediaQuery } from "../hooks/use-media-query"
import { usePageTitle } from "../hooks/use-page-title"
import { useRatingResult, type RatingOutcome } from "../hooks/use-rating-result"
import { battleLink, getKnownBattle, rememberBattle } from "../lib/battles"
import { buttonClass } from "../lib/ui"
import type { BattleResult, BattleState } from "../types/battle"

const InviteLink = ({ link }: { link: string }) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const [hint, setHint] = useState("")

  const handleCopy = async () => {
    try {
      // plain HTTP (no secure context) has no clipboard API
      if (!window.isSecureContext || !navigator.clipboard) throw new Error("no clipboard")
      await navigator.clipboard.writeText(link)
      setHint("Copied!")
    } catch {
      inputRef.current?.select()
      setHint("Press Ctrl+C to copy the selected link.")
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap justify-between gap-x-3 text-xs">
        <label htmlFor="invite-link" className="font-medium text-sub">Invite link</label>
        <span className="text-main" aria-live="polite">{hint}</span>
      </div>
      <div className="flex">
        <input
          id="invite-link"
          ref={inputRef}
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-10 min-w-0 flex-1 rounded-l-lg border border-input-border bg-input-bg px-3 font-mono text-xs text-text focus:border-accent focus:outline-none"
          aria-label="Invite link"
        />
        <Button icon="copy" onClick={handleCopy} className="rounded-l-none border-l-0" aria-label="Copy invite link">
          Copy
        </Button>
      </div>
    </div>
  )
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-xs text-sub">{label}</dt>
    <dd className="num truncate text-sm font-medium text-text">{value}</dd>
  </div>
)

const RANKED_WAIT_S = 60

/** A matchmaking lobby starts by itself when everyone is in; if nobody else comes in 60 s the server cancels it. */
const RankedWait = ({ players, max }: { players: number; max?: number }) => {
  const [left, setLeft] = useState(RANKED_WAIT_S)
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex flex-col gap-1" role="status">
      <p className="flex items-center gap-2 text-sm text-warn">
        <Icon name="users" className="h-4 w-4" />
        <span className="num">Waiting for opponents ({left} s)</span>
      </p>
      <p className="text-xs text-sub">
        {players}/{max ?? "?"} here. The battle starts by itself when everyone is in; if an opponent does not show up, the match is cancelled and your rating stays as it is.
      </p>
    </div>
  )
}

const LobbyCard = ({ state, battleId, inviteCode, onStart }: { state: BattleState; battleId: number; inviteCode?: string; onStart: () => void }) => {
  const players = state.participantsCount ?? 0
  const max = state.facts?.maxParticipants
  const canStart = state.isCreator && !state.isSpectator && players >= 2 && !state.ranked
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-surface-2 p-4">
      {state.ranked ? (
        <RankedWait players={players} max={max} />
      ) : (
        <p className="text-sm text-warn">
          Lobby · {players}/{max ?? "?"} players
          {state.isCreator
            ? players < 2
              ? " · share the link, you can start when a second player is in"
              : " · ready when you are"
            : " · waiting for the creator to start"}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Type" value={state.ranked ? "Ranked" : state.facts?.type === "group" ? "Group" : "1v1 duel"} />
        <Fact label="Duration" value={state.facts?.durationMinutes ? `${Math.round(state.facts.durationMinutes)} min` : "—"} />
        <Fact label="Players" value={`${players} of ${max ?? "?"}`} />
        <Fact label="Created by" value={state.ranked ? "Matchmaking" : state.isCreator ? "You" : state.facts?.creatorName ?? "—"} />
      </dl>
      {!state.ranked && <InviteLink link={battleLink(battleId, inviteCode)} />}
      {canStart && (
        <Button variant="primary" icon="play" onClick={onStart} aria-label="Start battle">
          Start battle
        </Button>
      )}
    </div>
  )
}

type ResultCardProps = { result: BattleResult; userId: number; isSpectator: boolean; taskId: number | null; ranked: boolean; rating: RatingOutcome; username: string }

const ResultCard = ({ result, userId, isSpectator, taskId, ranked, rating, username }: ResultCardProps) => {
  const won = result.winnerId !== null && result.winnerId === userId
  const draw = result.winnerId === null
  const title = draw ? "Draw" : won ? "Victory" : isSpectator ? `${result.winnerName ?? "A player"} won` : "Defeat"
  const line = draw
    ? result.reason === "time_up" ? "Time ran out before anyone passed every test." : "The battle ended without a winner."
    : result.reason === "forfeit"
      ? won
        ? "Your opponent left the battle."
        : isSpectator
          ? "A player left the battle."
          : "You were away for over a minute, so the battle was forfeited."
      : won
        ? "Your solution passed every test first."
        : `${result.winnerName ?? "Your opponent"} passed every test first.`
  const variant: CardVariant = won ? "result-win" : draw ? "result-draw" : isSpectator ? "default" : "result-loss"
  const icon: IconName = won ? "trophy" : draw ? "shield" : "swords"
  const tone = won ? "text-win" : draw ? "text-draw" : isSpectator ? "text-text" : "text-loss"
  return (
    <Card variant={variant} aria-label="Battle result" className="gap-3">
      <div>
        <p className={`flex items-center gap-2 text-2xl font-semibold ${tone}`}>
          <Icon name={icon} className="h-6 w-6" />
          {title}
        </p>
        <p className="mt-1 text-sm text-sub">{line}</p>
      </div>
      {ranked && <RankedResult outcome={rating} username={username} />}
      <div className="flex flex-wrap gap-2">
        {ranked ? (
          <RankedActions taskId={taskId} />
        ) : (
          <>
            <Link to={taskId ? `/unranked?task=${taskId}` : "/unranked"} className={buttonClass("primary")}>
              New battle
            </Link>
            <Link to="/unranked" className={buttonClass("secondary")}>
              Back to lobbies
            </Link>
            <Link to={taskId ? `/training?task=${taskId}` : "/training"} className={buttonClass("ghost")}>
              Practice this task
            </Link>
          </>
        )}
      </div>
    </Card>
  )
}

/** Leaving a running battle can cost the game, so it is asked once. */
const LeaveDialog = ({ open, ranked, to, onClose }: { open: boolean; ranked: boolean; to: string; onClose: () => void }) => {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (open && dialog && !dialog.open) dialog.showModal()
    if (!open && dialog?.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="leave-title" className="m-auto w-[min(26rem,calc(100vw-2rem))] max-w-none rounded-xl border border-card-border bg-sub-alt p-5 text-text">
      <h2 id="leave-title" className="text-lg font-semibold">Leave the battle?</h2>
      <p className="mt-2 text-sm text-sub">
        {ranked
          ? "The clock keeps running. If you are away for more than 60 seconds, you lose the battle and rating points."
          : "The battle goes on without you. You can come back by the same link while it is running."}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Stay</Button>
        <Link to={to} className={buttonClass("danger")}>Leave</Link>
      </div>
    </dialog>
  )
}

type Tab = "task" | "code" | "log"

type BattleViewProps = { battleId: number; role?: string; invite?: string; userId: number; username: string }

const CANCEL_REDIRECT_S = 5

const CancelledNotice = () => {
  const navigate = useNavigate()
  useEffect(() => {
    const t = setTimeout(() => navigate("/ranked"), CANCEL_REDIRECT_S * 1000)
    return () => clearTimeout(t)
  }, [navigate])
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-warn/50 bg-warn/10 p-4">
      <p className="font-semibold text-warn">Match cancelled</p>
      <p className="text-sm text-text/90">An opponent did not show up in time. Your rating did not change. Taking you back to ranked…</p>
      <Link to="/ranked" className={buttonClass("primary")}>Back to ranked</Link>
    </div>
  )
}

const BattleView = ({ battleId, role, invite, userId, username }: BattleViewProps) => {
  const [known] = useState(() => getKnownBattle(battleId))
  const battle = useBattle({ battleId, role, invite }, userId, username)
  const { state, taskInfo, timer } = battle
  const finishedRanked = state.ranked && state.phase === "finished"
  const rating = useRatingResult(battleId, finishedRanked, state.ratingChanges)
  const { refresh: refreshMyRating } = useMyRating()
  const ratingReady = rating.state === "ready"
  useEffect(() => {
    // the header shows my rating: it changed
    if (ratingReady) refreshMyRating()
  }, [ratingReady, refreshMyRating])
  usePageTitle(state.phase === "active" ? `${timer.label} · Battle #${battleId}` : `Battle #${battleId}`)

  useEffect(() => {
    if (invite) rememberBattle(battleId, { invite })
  }, [battleId, invite])

  const inviteCode = known.invite ?? invite ?? state.facts?.inviteCode ?? undefined
  const type = state.facts?.type ?? known.type
  const watchLink = `/battle/${battleId}?role=spectator${inviteCode ? `&invite=${encodeURIComponent(inviteCode)}` : ""}`
  const phaseLabel = { connecting: "Connecting…", lobby: "Lobby", active: "Live", finished: "Finished", closed: "Disconnected" }[state.phase]
  const phaseTone: Record<typeof state.phase, { tone: BadgeTone; icon?: IconName }> = {
    connecting: { tone: "neutral" },
    lobby: { tone: "warn", icon: "users" },
    active: { tone: "accent", icon: "lightning" },
    finished: { tone: "win", icon: "check" },
    closed: { tone: "neutral" },
  }

  const wide = useMediaQuery("(min-width: 1024px)")
  const [picked, setPicked] = useState<Tab>("task")
  const over = state.phase === "finished" || state.phase === "closed"
  const canCode = state.phase !== "lobby" && state.phase !== "connecting"
  const tab = picked === "code" && !canCode ? "task" : picked
  const top = useRef<HTMLDivElement>(null)
  const lastChat = state.logs.findLast((l) => l.level === "chat")
  const [seenChat, setSeenChat] = useState(lastChat)
  const pick = (next: Tab) => {
    setSeenChat(lastChat)
    setPicked(next)
    // scrolled down a long statement: the other panel starts at its top
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView()
  }
  // on a phone the result comes in above the panels: show it
  const decided = state.result !== null
  useEffect(() => {
    if (!decided || wide) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // puts the keyboard away
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [decided, wide])

  const [leaving, setLeaving] = useState(false)
  const home = state.ranked ? "/ranked" : "/unranked"
  const atStake = state.phase === "active" && !state.isSpectator
  // the battle never opened (private, unknown, full): the notice says it all, there is nothing to show under it
  const shut = state.phase === "closed" && !taskInfo && !battle.lookingUp

  const news = (
    <>
      {state.phase === "lobby" && !state.cancelled && (
        <LobbyCard state={state} battleId={battleId} inviteCode={inviteCode} onStart={battle.handleStart} />
      )}
      {state.result && (
        <ResultCard result={state.result} userId={userId} isSpectator={state.isSpectator} taskId={state.taskId} ranked={state.ranked} rating={rating} username={username} />
      )}
    </>
  )

  return (
    <div className="flex flex-1 flex-col gap-4 xl:min-h-0">
      <header className="block-in flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-card-border bg-sub-alt px-3 py-3 sm:gap-x-4 sm:px-4">
        <h1 className="text-base font-semibold text-text">
          Battle <span className="num">#{battleId}</span>
          {type && <span className="ml-2 text-sm font-normal text-sub">{type === "1v1" ? "1v1" : "Group"}</span>}
        </h1>
        <Badge {...phaseTone[state.phase]}>{phaseLabel}</Badge>
        {state.phase === "active" && wide && (
          <Timer label="Time left" time={timer.label} urgent={timer.remaining !== null && timer.remaining <= 60} />
        )}
        {state.participantsCount !== null && (
          <span className={`num inline-flex items-center gap-1 text-xs text-sub ${state.phase === "active" ? "" : "max-lg:hidden"}`}>
            <Icon name="users" className="h-3.5 w-3.5" />
            {state.participantsCount}/{state.facts?.maxParticipants ?? "?"}
            <span className="max-sm:sr-only"> players</span>
          </span>
        )}
        {state.isSpectator && (
          <span className="inline-flex items-center gap-1 text-xs text-sub">
            <Icon name="eye" className="h-3.5 w-3.5" />
            You are watching
          </span>
        )}
        {atStake ? (
          <Button size="sm" variant="danger" onClick={() => setLeaving(true)} className="ml-auto" aria-label="Leave the battle">Leave</Button>
        ) : (
          <Link to={home} className={`${buttonClass(over ? "secondary" : "danger", "sm")} ml-auto`} aria-label={over ? undefined : "Leave the battle"}>
            {over ? "Back" : "Leave"}
          </Link>
        )}
      </header>
      <LeaveDialog open={leaving && atStake} ranked={state.ranked} to={home} onClose={() => setLeaving(false)} />

      {state.cancelled && <CancelledNotice />}
      {state.ranked && state.facts?.type === "1v1" && state.phase === "active" && state.opponentLeft && !state.isSpectator && (
        <p role="status" className="animate-appear rounded-lg border border-warn/50 bg-warn/10 px-4 py-3 text-sm text-warn">
          {state.opponentLeft} left the battle. If they do not come back within 60 s, you win by forfeit.
        </p>
      )}
      {battle.lookingUp && <p role="status" className="text-sm text-sub">Loading the result…</p>}
      {state.closed && !state.cancelled && !battle.lookingUp && (
        <div role="alert" className="rounded-lg border border-error/60 bg-error/10 p-3 text-sm text-error">
          <p className="font-semibold">{state.closed.message}</p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {state.closed.code === 4409 && role !== "spectator" && !state.ranked && (
              <Link to={watchLink} className="font-semibold underline">Watch as a spectator</Link>
            )}
            {state.closed.code === 4001 && (
              <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">Use this tab</button>
            )}
            <Link to={state.ranked ? "/ranked" : "/unranked"} className="underline">{state.ranked ? "Back to ranked" : "Back to lobbies"}</Link>
          </div>
        </div>
      )}
      {state.error && <ErrorBanner error={state.error} onDismiss={battle.clearError} />}

      {!wide && news}

      <div ref={top} className="-mb-4 scroll-mt-2 lg:hidden" />
      {!shut && (
      <PhoneTabs<Tab>
        name="battle-tab"
        label="Show"
        value={tab}
        onChange={pick}
        options={[
          { value: "task", label: "Task" },
          ...(canCode ? [{ value: "code" as const, label: "Code" }] : []),
          {
            value: "log",
            label: (
              <>
                Log
                {tab !== "log" && lastChat !== seenChat && <span className="h-2 w-2 rounded-full bg-accent"><span className="sr-only">new message</span></span>}
              </>
            ),
          },
        ]}
        aside={state.phase === "active" && !wide && <Timer label="Time left" time={timer.label} urgent={timer.remaining !== null && timer.remaining <= 60} />}
      />
      )}

      {!shut && (
      <Panes id="battle" initial={[32, 46, 22]} min={[18, 30, 14]} labels={["the task", "your solution", "the battle log"]} className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_1.3fr] xl:min-h-[30rem]">
        <FloatingCard order={1} aria-label="Task" className={`xl:min-h-0 ${tab === "task" ? "" : "max-lg:hidden"}`}>
          <TaskPanel task={taskInfo} phase={state.phase} secret={state.ranked && state.phase === "lobby"} />
        </FloatingCard>

        <FloatingCard order={2} aria-label="Your solution" className={`gap-4 xl:min-h-0 ${tab === "code" ? "" : "max-lg:hidden"}`}>
          {wide && news}
          {wide && state.phase === "lobby" && (
            <p className="flex min-h-40 flex-1 items-center justify-center rounded-lg border border-dashed border-card-border text-sm text-sub">{state.isSpectator ? "The battle has not started yet." : "Your editor opens here when the battle starts."}</p>
          )}
          {state.phase === "connecting" && <Skeleton className="h-72" />}
          {canCode && (
            <CodePanel
              phase={state.phase}
              isSpectator={state.isSpectator}
              submitStatus={state.submitStatus}
              onSubmit={battle.handleSubmit}
              draftKey={`cb_battle_${battleId}`}
            />
          )}
        </FloatingCard>

        <FloatingCard order={3} title="Battle log" className={`min-h-80 lg:col-span-2 xl:col-span-1 xl:min-h-0 ${tab === "log" ? "max-lg:h-[70dvh]" : "max-lg:hidden"}`}>
          <LogPanel logs={state.logs} phase={state.phase} onSendChat={battle.handleChat} />
        </FloatingCard>
      </Panes>
      )}
    </div>
  )
}

export const BattlePage = () => {
  const { auth } = useAuthContext()
  const { id } = useParams()
  const [params] = useSearchParams()
  const battleId = Number(id)
  const role = params.get("role") ?? undefined
  const invite = params.get("invite") ?? undefined
  const userId = auth.status === "authenticated" ? auth.user.id : 0
  const username = auth.status === "authenticated" ? auth.user.username : ""

  if (!Number.isInteger(battleId) || battleId <= 0) {
    return (
      <FloatingCard className="flex-1 items-start gap-3">
        <h1 className="text-lg font-semibold text-text">This battle link is broken</h1>
        <p className="text-sm text-sub">A battle link looks like /battle/42. Ask for the link again or pick an open lobby.</p>
        <Link to="/unranked" className={buttonClass("primary")}>Back to lobbies</Link>
      </FloatingCard>
    )
  }

  // a new battle, role or invite is a new connection with a fresh state
  return <BattleView key={`${battleId}:${role}:${invite}`} battleId={battleId} role={role} invite={invite} userId={userId} username={username} />
}
