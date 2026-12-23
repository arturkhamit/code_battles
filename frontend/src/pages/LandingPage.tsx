import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Link } from "react-router-dom"
import { LogPanel } from "../components/LogPanel"
import { LeaderboardList } from "../components/rating/LeaderboardList"
import { LeagueBadge } from "../components/rating/parts"
import { LeagueProgress } from "../components/rating/RatingCard"
import { Button } from "../components/ui/Button"
import { DifficultyBadge } from "../components/ui/DifficultyBadge"
import { EmptyState } from "../components/ui/EmptyState"
import { Fold } from "../components/ui/Fold"
import { Icon } from "../components/ui/Icon"
import { LoadingButton } from "../components/ui/LoadingButton"
import { MenuButton } from "../components/ui/MenuButton"
import { Segmented } from "../components/ui/Segmented"
import { TestsBar } from "../components/ui/TestsBar"
import { Timer } from "../components/ui/Timer"
import { VerdictPanel } from "../components/VerdictPanel"
import { useMediaQuery } from "../hooks/use-media-query"
import { usePageTitle } from "../hooks/use-page-title"
import { BOARD, CATALOG, DUEL } from "../lib/landing"
import { LADDER } from "../lib/rating"
import { fetchLeaderboard } from "../lib/ratings"
import { buttonClass } from "../lib/ui"
import type { Language, LogEntry, SubmitStatus } from "../types/battle"
import type { LeaderboardRow } from "../types/rating"
import { Words } from "../components/ui/Words"

// The public front page: a board of tiles, every tile one true thing about codebattles.
// Tiles share one radius (8px) and 8px gaps; interface fragments carry data-ui
// and are the app's own components, so the page never shows a control that looks different inside.

const tile = "rounded-lg"
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

/** Sections rise into place once as they enter; without IntersectionObserver or with reduced motion they simply are there. */
const useReveal = () => {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === "undefined" || reduced()) return
    el.classList.add("js-reveal")
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in")
            io.unobserve(e.target)
          }
        }
      },
      // on a phone a flick outruns the entrance: start it before the block is on screen
      { rootMargin: window.matchMedia("(max-width: 1023px)").matches ? "0px 0px 20% 0px" : "0px 0px -10% 0px" },
    )
    el.querySelectorAll("[data-reveal]").forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [])
  return root
}

type DuelPhase = "idle" | "running" | "done"

const JUDGING_MS = 1600
const now = () => new Date().toLocaleTimeString()

/** The live thing: submit the sample solution and watch it pass all 84 judged tests; the opponent has just failed test 3. */
const useDuel = () => {
  const [phase, setPhase] = useState<DuelPhase>("idle")
  const [language, setLanguage] = useState<Language>("python")
  const [left, setLeft] = useState<number>(DUEL.durationS)
  const [logs, setLogs] = useState<LogEntry[]>(() => [
    { timestamp: now(), level: "system", message: `Battle started: ${DUEL.problem.name}` },
    { timestamp: now(), level: "error", message: `Opponent: wrong answer on test ${DUEL.rival.failsOn}` },
  ])

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (phase !== "running") return
    const t = setTimeout(() => {
      setPhase("done")
      setLogs((l) => [...l.slice(0, 2), { timestamp: now(), level: "success", message: `You: all ${DUEL.tests} tests passed. You win the duel.` }])
    }, reduced() ? 0 : JUDGING_MS)
    return () => clearTimeout(t)
  }, [phase])

  const choose = (next: Language) => {
    setLanguage(next)
    setPhase("idle")
  }
  return { phase, language, choose, left, logs, submit: () => setPhase("running") }
}
type Duel = ReturnType<typeof useDuel>

const EditorTile = ({ duel }: { duel: Duel }) => {
  const code = DUEL.you[duel.language]
  const status: SubmitStatus =
    duel.phase === "running" ? { kind: "running" }
    : duel.phase === "done" ? { kind: "accepted", message: "You won!", tests: { passed: DUEL.tests, total: DUEL.tests } }
    : { kind: "none" }
  return (
    <div data-ui className={`${tile} shutter overflow-hidden bg-sub-alt`} aria-label="Your editor in the demo duel" role="group">
      {/* a fixed height: as the output grows the editor gives way, as in a battle, and the page never jumps */}
      <div className="flex h-[22rem] flex-col gap-3 sm:h-[29.5rem] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <Segmented
            name="demo-language"
            label="Language of the demo solution"
            size="sm"
            className="w-44 sm:w-52"
            value={duel.language}
            onChange={duel.choose}
            disabled={duel.phase === "running"}
            options={[{ value: "python", label: "Python 3" }, { value: "cpp", label: "C++17" }]}
          />
          <Timer label="Time left in the demo battle" time={clock(duel.left)} />
        </div>
        <pre tabIndex={0} aria-label="The demo solution" className="min-h-0 flex-1 overflow-auto rounded-lg border border-input-border bg-bg p-3 font-mono text-sm leading-6 text-text">
          {code.map((line, i) => (
            <div key={i} className="flex gap-4">
              <span aria-hidden="true" className="w-3 shrink-0 text-right text-sub select-none">{i + 1}</span>
              <code className={line.startsWith("#") && duel.language === "python" ? "text-sub" : ""}>{line}</code>
            </div>
          ))}
        </pre>
        <div>
          <VerdictPanel status={status} isSpectator={false} idleText="No submission yet." sent={{ language: duel.language, lines: code.length }} />
        </div>
        <Button variant="primary" icon="play" onClick={duel.submit} loading={duel.phase === "running"}>
          {duel.phase === "running" ? "Running…" : duel.phase === "done" ? "Submit again" : "Submit"}
        </Button>
      </div>
    </div>
  )
}

const TestsTile = ({ duel }: { duel: Duel }) => {
  const done = duel.phase === "done"
  return (
    <div data-ui role="group" aria-label="Test results in the demo duel" className={`${tile} flex min-h-0 flex-col gap-5 overflow-hidden bg-sub-alt p-4 sm:p-5 max-lg:[&_[role=log]]:min-h-32`}>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium text-text">Opponent</span>
          <span className="num text-loss">Wrong answer on test {DUEL.rival.failsOn}</span>
        </div>
        <TestsBar state="failed" passed={DUEL.rival.failsOn - 1} total={DUEL.tests} />
      </div>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Public tests of {DUEL.problem.name}: input, expected output, and each program's output</caption>
        <thead className="text-xs text-sub">
          <tr>
            <th scope="col" className="w-full pb-1.5 font-medium">Input</th>
            <th scope="col" className="pb-1.5 pl-3 text-right font-medium">Expected</th>
            <th scope="col" className="pb-1.5 pl-3 text-right font-medium">You</th>
            <th scope="col" className="pb-1.5 pl-3 text-right font-medium">Opponent</th>
          </tr>
        </thead>
        <tbody>
          {DUEL.publicTests.map((t) => {
            const mine = DUEL.answer(t.input)
            const theirs = DUEL.rivalAnswer(t.input)
            return (
              <tr key={t.input}>
                <td className="max-w-0 truncate py-1 pr-3 text-text" title={t.input}><samp className="font-mono">{t.input.replace("\n", " ")}</samp></td>
                <td className="py-1 text-right text-text"><samp className="font-mono">{t.expected}</samp></td>
                <td className={`py-1 text-right ${!done ? "text-sub" : mine === t.expected ? "text-win" : "text-loss"}`}>{done ? <samp className="font-mono">{mine}</samp> : "–"}</td>
                <td className={`py-1 text-right ${theirs === t.expected ? "text-win" : "text-loss"}`}><samp className="font-mono">{theirs}</samp></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <LogPanel logs={duel.logs} phase="closed" onSendChat={() => {}} />
    </div>
  )
}

const navLink = "rounded-md px-3 py-2 text-sub transition-colors hover:text-text"

const TopRow = () => {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <header onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="grid grid-cols-[3.75rem_1fr_auto] gap-2">
        <Link to="/" className={`${tile} flex h-15 items-center justify-center bg-sub-alt text-main`} aria-label="codebattles, home">
          <Icon name="logo" className="h-7 w-7" />
        </Link>
        <div className={`${tile} flex items-center bg-sub-alt px-2 text-sm font-medium whitespace-nowrap max-md:justify-between lg:pl-[calc(50%-4.25rem)]`}>
          <nav aria-label="Main" className="flex items-center gap-1 max-md:hidden">
            <a href="#how" className={navLink}>How it works</a>
            <a href="#problems" className={navLink}>Problems</a>
            <Link to="/leaderboard" className={navLink}>Leaderboard</Link>
            <Link to="/login" className={`${navLink} text-text`}>Sign in</Link>
          </nav>
          <Link to="/login" className={`${navLink} text-text max-[374px]:hidden md:hidden`}>Sign in</Link>
          <span aria-hidden="true" className="min-[375px]:hidden" />
          <MenuButton open={open} onToggle={() => setOpen((o) => !o)} controls="landing-nav" className="md:hidden" />
        </div>
        <Link to="/register" className={`${tile} flex items-center bg-main px-4 text-sm font-semibold text-bg transition-colors hover:bg-main-hover sm:px-6`}>
          Create an account
        </Link>
      </div>
      <Fold open={open} className="md:hidden">
        <nav id="landing-nav" aria-label="Main" className={`${tile} mt-2 flex flex-col bg-sub-alt p-2 text-sm font-medium [&>a]:flex [&>a]:min-h-11 [&>a]:items-center`}>
          <a href="#how" onClick={close} className={navLink}>How it works</a>
          <a href="#problems" onClick={close} className={navLink}>Problems</a>
          <Link to="/leaderboard" className={navLink}>Leaderboard</Link>
          <Link to="/login" className={navLink}>Sign in</Link>
        </nav>
      </Fold>
    </header>
  )
}

const Hero = ({ duel }: { duel: Duel }) => (
  <div className="grid gap-2 lg:grid-cols-2">
    <div className={`${tile} flex items-end bg-sub-alt p-5 max-lg:-order-2 lg:p-6`}>
      <h1 className="font-semibold leading-[0.88] tracking-[-0.05em] text-text text-[clamp(4.5rem,12.5vw,15rem)]">
        <span className="enter-line block" style={{ "--i": 0 } as CSSProperties}>code</span>
        <span className="enter-line block text-main" style={{ "--i": 1 } as CSSProperties}>battles</span>
      </h1>
    </div>
    <EditorTile duel={duel} />
    <div className="grid gap-2 max-lg:-order-1 sm:grid-cols-2 lg:col-start-2 lg:row-start-2">
      <p className={`${tile} enter-line bg-surface-2 p-5 text-[clamp(1.125rem,2vw,2rem)] leading-snug text-text sm:p-6`} style={{ "--i": 2 } as CSSProperties}>
        <Words>Live coding duels. Same problem, 30 minutes, and the first solution to pass every test wins.</Words>
      </p>
      <p className={`${tile} enter-line bg-main p-5 text-[clamp(1.125rem,2vw,2rem)] leading-snug font-medium text-bg sm:p-6`} style={{ "--i": 3 } as CSSProperties}>
        <Words>1,000 problems, Python 3 and C++17, and an Elo rating that starts at 1200.</Words>
      </p>
    </div>
    <div className="lg:col-start-1 lg:row-start-2 lg:grid">
      <TestsTile duel={duel} />
    </div>
  </div>
)

const STAGES = [
  { what: "Two minutes", grow: 2, tone: "bg-surface-2 text-text", clause: "First, create an account with a username and an email." },
  { what: "While you wait", grow: 2, tone: "bg-input-border text-text", clause: "Then press Find match. The rating range widens while you wait." },
  { what: "Up to 30 minutes", grow: 30, tone: "bg-main text-bg", clause: "Then solve the same problem as your opponent. The first full pass wins." },
  { what: "At once", grow: 1, tone: "bg-accent text-bg", clause: "Last, both ratings move. Beating a stronger player moves yours more." },
]

const HowItWorks = () => (
  <section id="how" aria-labelledby="how-title" className="scroll-mt-4 pt-14 lg:pt-24">
    <h2 id="how-title" data-reveal className="mb-6 px-2 text-display lg:mb-8 text-text">
      <Words>How a battle goes</Words>
    </h2>
    <ol data-ui className="grid gap-2 lg:flex lg:flex-row" aria-label="The stages of a ranked battle, sized by how long each takes">
      {STAGES.map((s, i) => (
        <li key={s.what} data-reveal style={{ "--i": i, flexGrow: s.grow } as CSSProperties} className="flex min-w-0 max-lg:rounded-lg max-lg:bg-sub-alt lg:min-w-[12%] lg:basis-0 lg:flex-col lg:gap-3">
          <div className={`${tile} ${s.tone} flex items-center p-4 max-lg:w-28 max-lg:shrink-0 lg:h-28 lg:items-start lg:p-5`}>
            <span className="text-base leading-tight font-semibold lg:text-2xl">{s.what}</span>
          </div>
          <p className="text-base leading-snug text-text max-lg:p-4 lg:max-w-[24ch] lg:px-2 lg:text-lg"><Words>{s.clause}</Words></p>
        </li>
      ))}
    </ol>
  </section>
)

const ProblemBoard = () => {
  const [open, setOpen] = useState(BOARD[3].id)
  const roll = () => {
    const rest = BOARD.filter((p) => p.id !== open)
    setOpen(rest[Math.floor(Math.random() * rest.length)].id)
  }
  return (
    <section id="problems" aria-labelledby="problems-title" className="scroll-mt-4 pt-14 lg:pt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-2">
        <h2 id="problems-title" data-reveal className="text-display text-text">
          <Words>The problem board</Words>
        </h2>
        <div data-reveal className="flex flex-col items-start gap-4" style={{ "--i": 1 } as CSSProperties}>
          <p className="max-w-[40ch] text-lg leading-snug text-text">
            <Words>{CATALOG.total.toLocaleString("en")} problems from {CATALOG.sources.slice(0, -1).join(", ")} and {CATALOG.sources.at(-1)}. A few of them, open any row:</Words>
          </p>
          <LoadingButton icon="shuffle" onAction={roll} pendingLabel="Rolling…" successLabel="Rolled">Random problem</LoadingButton>
        </div>
      </div>
      <ul data-ui aria-label="Problems from the catalogue" className="mt-6 flex flex-col gap-1 lg:mt-8">
        {BOARD.map((p, i) => {
          const isOpen = p.id === open
          return (
            <li key={p.id} data-reveal style={{ "--i": i } as CSSProperties}>
              <div className={`${tile} transition-colors duration-300 ${isOpen ? "bg-main text-bg" : "bg-sub-alt text-text hover:bg-surface-2"}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`problem-${p.id}`}
                  onClick={() => setOpen(p.id)}
                  className="grid min-h-16 w-full grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 rounded-lg px-3 text-left sm:px-4 lg:min-h-18 lg:grid-cols-[4rem_1fr_11rem_7rem_6rem_8rem]"
                >
                  <span className={`num text-sm ${isOpen ? "" : "text-sub"}`}>{p.id}</span>
                  <span className="min-w-0 text-lg leading-tight font-semibold [overflow-wrap:anywhere] sm:text-2xl lg:truncate">{p.name}</span>
                  <span className="hidden text-lg lg:block">{p.source}</span>
                  <span className="num hidden text-right text-lg lg:block">{p.cfRating}</span>
                  <span className="num hidden text-right text-lg lg:block">{p.timeLimitS} s</span>
                  <span className={`flex justify-self-end rounded-full px-2.5 py-1.5 ${isOpen ? "bg-bg" : ""}`}>
                    <DifficultyBadge label={p.difficulty} />
                  </span>
                </button>
                <Fold open={isOpen}>
                  <p id={`problem-${p.id}`} className="max-w-[68ch] pr-4 pb-6 pl-[4.25rem] text-base leading-snug sm:pl-[4.5rem] sm:text-lg lg:pl-24">
                    <Words>{p.lead}</Words>
                    <span className="num mt-2 block text-sm lg:hidden">
                      {p.source} · rating {p.cfRating} · {p.timeLimitS} s per test
                    </span>
                  </p>
                </Fold>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const START = 1200
const STANDING = { rating: START, league: { key: "silver", label: "Silver" }, next_league: { key: "gold", label: "Gold", at: 1400 } } as const

/** The real top five from the public API; empty while loading, with no players yet, or with no answer. */
const useTopPlayers = () => {
  const [rows, setRows] = useState<LeaderboardRow[]>([])
  useEffect(() => {
    let cancelled = false
    fetchLeaderboard({ limit: 5, offset: 0 }).then((r) => {
      if (!cancelled && r.ok) setRows(r.data.results)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return rows
}

const Standings = () => {
  const rows = useTopPlayers()
  return (
    <section id="rating" aria-labelledby="rating-title" className="scroll-mt-4 pt-14 lg:pt-24">
      <h2 id="rating-title" data-reveal className="mb-6 px-2 text-display lg:mb-8 text-text"><Words>Climb the ladder</Words></h2>
      <div className="grid gap-2 lg:grid-cols-[2fr_3fr]">
        <div data-reveal className={`${tile} flex flex-col justify-between gap-6 bg-sub-alt lg:gap-10 p-5 sm:p-6`}>
          <p className="max-w-[36ch] text-lg leading-snug text-text lg:text-2xl lg:leading-snug">
            <Words>You join at {START}, in Silver. Gold is {STANDING.next_league.at - START} points up, and every ranked battle moves you along this bar.</Words>
          </p>
          <div data-ui><LeagueProgress p={STANDING} /></div>
        </div>
        <div data-ui data-reveal style={{ "--i": 1 } as CSSProperties} className={`${tile} flex min-w-0 flex-col gap-4 bg-sub-alt p-5 sm:p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-base font-semibold text-text">Leaderboard</h3>
            {rows.length > 0 && <Link to="/leaderboard" className="text-sm text-accent hover:underline">All players</Link>}
          </div>
          {rows.length > 0 ? (
            <LeaderboardList rows={rows} />
          ) : (
            <EmptyState title="Your name goes here" action={<Link to="/register" className={buttonClass("secondary")}>Create an account</Link>}>
              Three ranked games put you on the leaderboard.
            </EmptyState>
          )}
        </div>
      </div>
    </section>
  )
}

const Figures = () => (
  <section aria-labelledby="figures-title" className="grid gap-2 pt-14 lg:grid-cols-12 lg:pt-24">
    <h2 id="figures-title" data-reveal className="mb-4 px-2 text-title text-text lg:col-span-12">
      <Words>Problems, time and rating</Words>
    </h2>
    <div data-reveal className={`${tile} flex flex-col justify-between gap-4 bg-main p-5 text-bg lg:col-span-6 lg:min-h-64 lg:p-6`}>
      <p className="num text-display">{CATALOG.total.toLocaleString("en")}</p>
      <p className="max-w-[32ch] text-lg leading-snug">
        <Words>problems: {CATALOG.difficulty.easy} easy, {CATALOG.difficulty.medium} medium, {CATALOG.difficulty.hard} hard and {CATALOG.difficulty.unknown} without a grade yet.</Words>
      </p>
    </div>
    <div className="grid grid-cols-2 gap-2 lg:col-span-6 lg:grid-cols-6">
      <div data-reveal style={{ "--i": 1 } as CSSProperties} className={`${tile} flex flex-col gap-3 bg-text p-5 lg:justify-between lg:p-6 text-bg lg:col-span-3`}>
        <p className="num text-display">30</p>
        <p className="text-lg leading-snug"><Words>minutes for a duel, or for a battle of three or four players.</Words></p>
      </div>
      <div data-reveal style={{ "--i": 2 } as CSSProperties} className={`${tile} flex flex-col gap-3 bg-surface-2 p-5 text-text lg:justify-between lg:p-6 lg:col-span-3`}>
        <p className="num text-display">1200</p>
        <p className="text-lg leading-snug"><Words>is where every rating starts. Six leagues run from Bronze to Master.</Words></p>
      </div>
    </div>
  </section>
)

const Close = ({ large }: { large: boolean }) => (
  <section aria-labelledby="close-title" className="grid gap-2 pt-14 lg:grid-cols-12 lg:pt-24">
    <img
      src="/landing/chess-clock.jpg"
      width={900}
      height={754}
      loading="lazy"
      decoding="async"
      alt="A two-faced chess clock on a wooden table: one dial for each player"
      className={`${tile} h-full min-h-60 w-full object-cover max-lg:hidden lg:col-span-3 lg:-ml-2 lg:w-[calc(100%+0.5rem)] lg:rounded-l-none`}
    />
    <div data-reveal className={`${tile} flex flex-col justify-center gap-5 bg-main p-5 text-bg sm:p-10 lg:col-span-6 lg:min-h-90`}>
      <h2 id="close-title" className="text-title"><Words>Start with your first duel</Words></h2>
      <p className="max-w-[46ch] text-lg leading-snug">
        <Words>Warm up on any problem in Training, or go straight to ranked. Your rating starts at 1200 and settles after ten games.</Words>
      </p>
      <div>
        <Link to="/register" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-bg px-6 text-base font-semibold text-text transition hover:bg-sub-alt">
          Create an account
        </Link>
      </div>
    </div>
    <ol data-ui aria-label="Leagues and the rating each starts at" className={`${tile} flex flex-col justify-center gap-2 bg-sub-alt p-5 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-6 max-lg:gap-y-3 lg:col-span-3 lg:-mr-2 lg:rounded-r-none`}>
      {[...LADDER].reverse().map((l) => (
        <li key={l.key} className="flex items-center justify-between gap-2">
          <LeagueBadge league={l} size={large ? "lg" : "md"} />
          <span className="num text-lg font-semibold text-text">{l.from}</span>
        </li>
      ))}
    </ol>
  </section>
)

const WORD = "codebattles"
const BLOCKS = ["bg-main", "bg-accent", "bg-text"]
const HEIGHTS = [78, 92, 64, 100, 70, 86, 96, 60, 82, 74, 90]

const Footer = () => (
  <footer className="pt-14 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pt-24 [&>div:not(:first-child)]:px-2">
    <div role="img" aria-label="codebattles" className="flex h-20 items-end gap-1 lg:h-44">
      {WORD.split("").map((ch, i) => (
        <span
          key={i}
          className={`${BLOCKS[i % BLOCKS.length]} flex flex-1 items-end justify-center rounded-md pb-[1vw] text-[clamp(1.5rem,6.6vw,7.5rem)] leading-none font-semibold text-bg`}
          style={{ height: `${HEIGHTS[i]}%` }}
        >
          {ch}
        </span>
      ))}
    </div>
    <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 lg:mt-14 text-sm lg:grid-cols-12">
      {[
        { title: "Play", links: [["Training", "/training"], ["Unranked", "/unranked"], ["Ranked", "/ranked"]] },
        { title: "Compete", links: [["Leaderboard", "/leaderboard"]] },
        { title: "Account", links: [["Sign in", "/login"], ["Create an account", "/register"]] },
        { title: "About", links: [["About codebattles", "/about"], ["Security", "/security"]] },
      ].map((col) => (
        <nav key={col.title} aria-label={col.title} className="flex flex-col gap-2 lg:col-span-2">
          <p className="font-medium text-text">{col.title}</p>
          {col.links.map(([label, to]) => (
            <Link key={to} to={to} className="text-sub transition hover:text-text pointer-coarse:-my-1 pointer-coarse:py-2.5">{label}</Link>
          ))}
        </nav>
      ))}
      <p className="col-span-2 max-w-[60ch] text-sub lg:col-span-4 lg:justify-self-end lg:text-right">
        Problems come from public contest archives: {CATALOG.sources.join(", ")}. Chess clock photograph by Александр Сигачёв, CC0, via{" "}
        <a href="https://commons.wikimedia.org/w/index.php?curid=171827316" className="underline underline-offset-2 hover:text-text">Wikimedia Commons</a>.
      </p>
    </div>
    <div className="mt-8 flex items-center justify-between gap-4 text-sm lg:mt-12 text-sub">
      <p>© {new Date().getFullYear()} codebattles</p>
      <a href="#top" className="inline-flex min-h-10 items-center rounded-lg bg-sub-alt px-4 font-medium text-text transition hover:bg-surface-2 pointer-coarse:min-h-11">Back to top</a>
    </div>
  </footer>
)

export const LandingPage = () => {
  usePageTitle("")
  const root = useReveal()
  const duel = useDuel()
  const large = useMediaQuery("(min-width: 1024px)")
  return (
    <div ref={root} id="top" className="landing flex min-h-dvh flex-col gap-2 bg-bg p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <TopRow />
      <main className="flex flex-col">
        <Hero duel={duel} />
        <HowItWorks />
        <ProblemBoard />
        <Standings />
        <Figures />
        <Close large={large} />
      </main>
      <Footer />
    </div>
  )
}
