import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { useLocation } from "react-router-dom"
import { AuthContext } from "../../hooks/auth-context"
import { guidesEnabled, guidesVersion, hasSeen, markSeen, subscribeGuides } from "../../lib/onboarding"
import { Button } from "../ui/Button"
import { Icon, type IconName } from "../ui/Icon"
import { Words } from "../ui/Words"

const MODES: { icon: IconName; name: string; text: string }[] = [
  { icon: "book", name: "Training", text: "Solve tasks from the catalog on your own." },
  { icon: "lightning", name: "Unranked", text: "Create a battle and share the link with friends. Your rating does not change." },
  { icon: "swords", name: "Ranked", text: "Matchmaking against players of your level. Elo rating, everyone starts at 1200." },
]

const SLIDES: { title: string; body: ReactNode }[] = [
  {
    title: "Welcome to Code Battles",
    body: <p><Words>Compete by solving programming tasks. Everyone in a battle gets the same task, and the first player to submit a solution that passes all the tests wins.</Words></p>,
  },
  {
    title: "Three ways to play",
    body: (
      <ul className="flex flex-col gap-3">
        {MODES.map((m) => (
          <li key={m.name} className="flex gap-3">
            <Icon name={m.icon} className="mt-0.5 h-5 w-5 text-accent" />
            <p>
              <span className="font-medium text-text">{m.name}.</span> <Words>{m.text}</Words>
            </p>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Leaderboard and profile",
    body: (
      <>
        <p><Words>You get a place on the leaderboard after 3 ranked games. Your profile opens from your name in the navigation (the menu on a phone).</Words></p>
        <p className="mt-3"><Words>Each tab also shows a short tip the first time you open it.</Words></p>
      </>
    ),
  },
]

const Slides = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDialogElement>(null)
  const [i, setI] = useState(0)
  const last = i === SLIDES.length - 1
  const slide = SLIDES[i]

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  // Next has the focus on every slide: Back and Skip come and go, and Enter keeps paging
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-primary]")?.focus()
  }, [i])

  return (
    <dialog
      ref={ref}
      onClose={onClose} // Esc, Skip and Let's go all end here
      aria-labelledby="welcome-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] max-w-none rounded-xl border border-card-border bg-sub-alt p-0 text-text"
    >
      <div className="flex flex-col gap-5 p-4 pt-5 sm:p-6">
        <div className="flex flex-col gap-3">
          <h2 id="welcome-title" className="text-lg font-semibold text-text">
            <Words key={i}>{slide.title}</Words>
          </h2>
          <div key={i} className="text-sm sm:min-h-44 text-sub">{slide.body}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="mr-auto flex items-center gap-1.5" role="img" aria-label={`Step ${i + 1} of ${SLIDES.length}`}>
            {SLIDES.map((s, n) => (
              <span key={s.title} className={`h-1.5 w-1.5 rounded-full ${n === i ? "bg-accent" : "bg-input-border"}`} />
            ))}
          </div>
          {!last && (
            <Button variant="ghost" onClick={() => ref.current?.close()}>
              Skip
            </Button>
          )}
          {i > 0 && <Button onClick={() => setI(i - 1)}>Back</Button>}
          <Button variant="primary" data-primary onClick={() => (last ? ref.current?.close() : setI(i + 1))}>
            {last ? "Let's go" : "Next"}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/** The intro for a new player: once, on any page of the layout but a battle and an invite (they are not interrupted). */
export const Welcome = () => {
  const auth = useContext(AuthContext)?.auth
  const { pathname } = useLocation()
  useSyncExternalStore(subscribeGuides, guidesVersion)
  const [closed, setClosed] = useState(false)
  const userId = auth?.status === "authenticated" ? auth.user.id : null
  const interrupts = /^\/(battle|join)\//.test(pathname)
  if (closed || userId === null || interrupts || !guidesEnabled() || hasSeen(userId, "welcome")) return null
  return (
    <Slides
      onClose={() => {
        markSeen(userId, "welcome")
        setClosed(true)
      }}
    />
  )
}
