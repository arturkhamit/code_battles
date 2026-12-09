import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Link } from "react-router-dom"
import { Icon } from "../components/ui/Icon"
import { usePageTitle } from "../hooks/use-page-title"
import { BOARD, CATALOG, DUEL, LEAGUES, type BoardProblem } from "../lib/landing"

// The public front page: a board of tiles, every tile one true thing about codebattles.
// Tiles share one radius (8px) and 8px gaps; interface fragments carry data-ui.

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
      { rootMargin: "0px 0px -10% 0px" },
    )
    el.querySelectorAll("[data-reveal]").forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [])
  return root
}

type DuelPhase = "idle" | "running" | "done"

/** The live thing: Run the sample solution and watch it pass all 84 judged tests while the opponent's fails test 3. */
const useDuel = () => {
  const [started, setStarted] = useState(false)
  const [passed, setPassed] = useState(0)
  const [left, setLeft] = useState<number>(DUEL.durationS)
  const phase: DuelPhase = !started ? "idle" : passed < DUEL.tests ? "running" : "done"

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (phase !== "running") return
    const t = setInterval(() => setPassed((n) => Math.min(DUEL.tests, n + 2)), 40)
    return () => clearInterval(t)
  }, [phase])

  const run = () => {
    setStarted(true)
    // reduced motion: the result at once, no count-up
    setPassed(reduced() ? DUEL.tests : 0)
  }
  return { phase, passed, left, run }
}

const EditorTile = ({ duel }: { duel: ReturnType<typeof useDuel> }) => (
  <div data-ui className={`${tile} shutter flex min-h-0 flex-col overflow-hidden bg-sub-alt`} aria-label="Your editor in the demo duel" role="group">
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 bg-surface-2 px-4 py-2.5 text-sm">
        <span className="min-w-0 truncate text-sub">
          <span className="text-text">phone_numbers.py</span> · Python 3
        </span>
        <span className="num inline-flex shrink-0 items-center gap-1.5 font-semibold text-text" role="timer" aria-label="Time left in the demo battle">
          <Icon name="clock" className="h-4 w-4 text-sub" />
          {clock(duel.left)}
        </span>
      </div>
      <pre className="flex-1 overflow-hidden p-4 font-mono text-[15px] leading-7 text-text sm:p-5 sm:text-[17px]">
        {DUEL.you.code.map((line, i) => (
          <div key={i} className="flex gap-4">
            <span aria-hidden="true" className="w-4 shrink-0 text-right text-sub/60 select-none">{i + 1}</span>
            <code className={line.startsWith("#") ? "text-sub" : ""}>{line}</code>
          </div>
        ))}
      </pre>
      <div className="flex items-center justify-between gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
        <p className="text-sm text-sub">{DUEL.problem.name} · {DUEL.tests} tests</p>
        <button
          type="button"
          onClick={duel.run}
          disabled={duel.phase === "running"}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-main px-4 text-sm font-semibold text-bg transition hover:bg-main-hover disabled:bg-surface-2 disabled:text-sub pointer-coarse:min-h-11"
        >
          <Icon name="play" className="h-4 w-4" />
          {duel.phase === "done" ? "Run again" : "Run"}
        </button>
      </div>
    </div>
  </div>
)

const Lane = ({ name, passed, verdict, tone }: { name: string; passed: number; verdict: string; tone: "win" | "loss" | "idle" }) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="font-medium text-text">{name}</span>
      <span className={`num ${tone === "win" ? "text-win" : tone === "loss" ? "text-loss" : "text-sub"}`}>{verdict}</span>
    </div>
    <div className="h-3 overflow-hidden rounded-full bg-bg" aria-hidden="true">
      <div className={`h-full rounded-full transition-[width] duration-100 ${tone === "loss" ? "bg-loss" : "bg-main"}`} style={{ width: `${(passed / DUEL.tests) * 100}%` }} />
    </div>
  </div>
)

const TestsTile = ({ duel }: { duel: ReturnType<typeof useDuel> }) => {
  const started = duel.phase !== "idle"
  const rivalPassed = started ? DUEL.rival.failsOn - 1 : 0
  const youVerdict = duel.phase === "done" ? `Accepted ${DUEL.tests}/${DUEL.tests}` : started ? `${duel.passed}/${DUEL.tests}` : "Not run yet"
  return (
    <div data-ui role="group" aria-label="Test results in the demo duel" className={`${tile} flex min-h-0 flex-col justify-between gap-6 overflow-hidden bg-sub-alt p-5 sm:p-6`}>
      <div className="flex flex-col gap-5">
        <Lane name="You" passed={duel.passed} verdict={youVerdict} tone={duel.phase === "done" ? "win" : "idle"} />
        <Lane name="Opponent" passed={rivalPassed} verdict={started ? `Wrong answer on test ${DUEL.rival.failsOn}` : "Not run yet"} tone={started ? "loss" : "idle"} />
      </div>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Public tests of {DUEL.problem.name}: input, expected output, and each program's output</caption>
        <thead className="text-sub">
          <tr>
            <th scope="col" className="pb-2 font-normal">Input</th>
            <th scope="col" className="pb-2 font-normal">Expected</th>
            <th scope="col" className="pb-2 font-normal">You</th>
            <th scope="col" className="pb-2 font-normal">Opponent</th>
          </tr>
        </thead>
        <tbody>
          {DUEL.publicTests.map((t) => {
            const mine = DUEL.answer(t.input)
            const theirs = DUEL.rivalAnswer(t.input)
            return (
              <tr key={t.input} className="align-top">
                <td className="max-w-0 truncate py-1 pr-3 text-text" title={t.input}><samp className="font-mono">{t.input.replace("\n", " ")}</samp></td>
                <td className="py-1 pr-3 text-text"><samp className="font-mono">{t.expected}</samp></td>
                <td className={`py-1 pr-3 ${!started ? "text-sub" : mine === t.expected ? "text-win" : "text-loss"}`}>{started ? <samp className="font-mono">{mine}</samp> : "–"}</td>
                <td className={`py-1 ${!started ? "text-sub" : theirs === t.expected ? "text-win" : "text-loss"}`}>{started ? <samp className="font-mono">{theirs}</samp> : "–"}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <ol className="flex flex-col gap-1.5 font-mono text-sm" aria-live="polite">
        <li className="text-yellow"><samp>Battle started: {DUEL.problem.name}</samp></li>
        {started && <li className="text-error"><samp>Opponent: wrong answer on test {DUEL.rival.failsOn}</samp></li>}
        {duel.phase === "done" ? <li className="text-win"><samp>You: all {DUEL.tests} tests passed. You win the duel.</samp></li> : <li className="text-sub"><samp>Press Run to submit the solution.</samp></li>}
      </ol>
    </div>
  )
}

const TopRow = () => (
  <nav aria-label="Main" className="grid grid-cols-[3.75rem_1fr_auto] gap-2 sm:h-15">
    <Link to="/" className={`${tile} flex h-15 items-center justify-center bg-sub-alt text-main`} aria-label="codebattles, home">
      <Icon name="logo" className="h-7 w-7" />
    </Link>
    <div className={`${tile} flex items-center gap-1 bg-sub-alt px-2 text-sm whitespace-nowrap lg:pl-[calc(50%-4.25rem)]`}>
      <a href="#how" className="hidden rounded-md px-3 py-2 text-sub transition hover:text-text lg:block">How it works</a>
      <a href="#problems" className="hidden rounded-md px-3 py-2 text-sub transition hover:text-text md:block">Problems</a>
      <Link to="/leaderboard" className="hidden rounded-md px-3 py-2 text-sub transition hover:text-text md:block">Leaderboard</Link>
      <Link to="/login" className="rounded-md px-3 py-2 text-text transition hover:text-accent">Sign in</Link>
    </div>
    <Link to="/register" className={`${tile} flex items-center bg-main px-4 text-sm font-semibold text-bg transition hover:bg-main-hover sm:px-6`}>
      Create an account
    </Link>
  </nav>
)

const Hero = ({ duel }: { duel: ReturnType<typeof useDuel> }) => (
  <header className="grid gap-2 lg:h-[calc(100svh-5.25rem)] lg:min-h-[40rem] lg:grid-cols-2 lg:grid-rows-2">
    <div className={`${tile} flex min-h-[30svh] items-end bg-sub-alt p-6`}>
      <h1 className="font-semibold leading-[0.88] tracking-[-0.05em] text-text text-[clamp(4.5rem,9.4vw,10rem)]">
        <span className="enter-line block" style={{ "--i": 0 } as CSSProperties}>code</span>
        <span className="enter-line block text-main" style={{ "--i": 1 } as CSSProperties}>battles</span>
      </h1>
    </div>
    <EditorTile duel={duel} />
    <div className="grid grid-cols-2 gap-2 lg:col-start-2 lg:row-start-2">
      <p className={`${tile} enter-line bg-surface-2 p-5 text-[clamp(1.125rem,1.7vw,1.5rem)] leading-snug text-text sm:p-6`} style={{ "--i": 2 } as CSSProperties}>
        Live coding duels. Same problem, 30 minutes, and the first solution to pass every test wins.
      </p>
      <p className={`${tile} enter-line bg-main p-5 text-[clamp(1.125rem,1.7vw,1.5rem)] leading-snug font-medium text-bg sm:p-6`} style={{ "--i": 3 } as CSSProperties}>
        1,000 problems, Python 3 and C++17, and an Elo rating that starts at 1200.
      </p>
    </div>
    <div className="lg:col-start-1 lg:row-start-2 lg:grid">
      <TestsTile duel={duel} />
    </div>
  </header>
)

const STAGES = [
  { what: "Two minutes", grow: 2, tone: "bg-surface-2 text-text", clause: "First, create an account with a username and an email." },
  { what: "While you wait", grow: 2, tone: "bg-input-border text-text", clause: "Then press Find match. The rating range widens while you wait." },
  { what: "Up to 30 minutes", grow: 30, tone: "bg-main text-bg", clause: "Then solve the same problem as your opponent. The first full pass wins." },
  { what: "At once", grow: 1, tone: "bg-accent text-bg", clause: "Last, both ratings move. Beating a stronger player moves yours more." },
]

const HowItWorks = () => (
  <section id="how" aria-labelledby="how-title" className="scroll-mt-4 px-2 pt-24 lg:pt-32">
    <h2 id="how-title" data-reveal className="mb-16 max-w-[14ch] text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] font-semibold tracking-[-0.04em] text-text">
      How a battle goes
    </h2>
    <ol data-ui className="grid gap-x-1.5 gap-y-6 md:grid-cols-2 lg:flex lg:flex-row lg:gap-1.5" aria-label="The stages of a ranked battle, sized by how long each takes">
      {STAGES.map((s, i) => (
        <li key={s.what} data-reveal style={{ "--i": i, flexGrow: s.grow } as CSSProperties} className="flex min-w-0 flex-col gap-3 lg:min-w-[12%] lg:basis-0">
          <div className={`${tile} ${s.tone} flex min-h-18 items-start p-5 lg:h-[22vh]`}>
            <span className="text-2xl leading-tight font-semibold">{s.what}</span>
          </div>
          <p className="max-w-[24ch] text-[17px] leading-snug text-text">{s.clause}</p>
        </li>
      ))}
    </ol>
  </section>
)

const difficultyBlock: Record<BoardProblem["difficulty"], string> = { easy: "bg-win text-bg", medium: "bg-draw text-bg", hard: "bg-loss text-bg" }
const difficultyWord: Record<BoardProblem["difficulty"], string> = { easy: "Easy", medium: "Medium", hard: "Hard" }

const ProblemBoard = () => {
  const [open, setOpen] = useState(BOARD[3].id)
  return (
    <section id="problems" aria-labelledby="problems-title" className="scroll-mt-4 pt-24 lg:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-2">
        <h2 id="problems-title" data-reveal className="text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] font-semibold tracking-[-0.04em] text-text">
          The problem board
        </h2>
        <p data-reveal className="max-w-[40ch] text-[17px] leading-snug text-text" style={{ "--i": 1 } as CSSProperties}>
          {CATALOG.total.toLocaleString("en")} problems from {CATALOG.sources.slice(0, -1).join(", ")} and {CATALOG.sources.at(-1)}. A few of them, open any row:
        </p>
      </div>
      <div className="mt-12 overflow-hidden">
        <ul data-ui aria-label="Problems from the catalogue" className="-my-9 flex flex-col gap-1">
          {BOARD.map((p, i) => {
            const isOpen = p.id === open
            return (
              <li key={p.id} data-reveal style={{ "--i": i } as CSSProperties}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(p.id)}
                  className={`grid w-full grid-cols-[3.5rem_1fr_auto] items-center gap-x-4 px-3 text-left transition-colors sm:px-4 lg:grid-cols-[5rem_1fr_11rem_7rem_6rem_8rem] ${
                    isOpen ? "min-h-50 bg-main py-6 text-bg lg:min-h-54" : "min-h-16 bg-sub-alt text-text hover:bg-surface-2 lg:min-h-18"
                  }`}
                >
                  <span className={`num text-sm ${isOpen ? "self-start pt-1 text-bg/70" : "self-center text-sub"}`}>#{p.id}</span>
                  <span className="min-w-0">
                    <span className={`block font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] lg:truncate ${isOpen ? "text-[2.5rem] leading-tight max-lg:text-2xl" : "text-2xl"}`}>{p.name}</span>
                    {isOpen && (
                      <span className="mt-3 block max-w-[60ch] text-[17px] leading-snug font-normal">
                        {p.lead}
                        <span className="mt-2 block lg:hidden">
                          {p.source} · rating {p.cfRating} · {p.timeLimitS} s per test
                        </span>
                      </span>
                    )}
                  </span>
                  <span className={`hidden text-[17px] lg:block ${isOpen ? "self-start" : ""}`}>{p.source}</span>
                  <span className={`num hidden text-[17px] lg:block ${isOpen ? "self-start" : ""}`}>{p.cfRating}</span>
                  <span className={`num hidden text-[17px] lg:block ${isOpen ? "self-start" : ""}`}>{p.timeLimitS} s</span>
                  <span className={`justify-self-end rounded-md px-3 py-1.5 text-sm font-semibold ${isOpen ? "self-start bg-bg text-text" : difficultyBlock[p.difficulty]}`}>
                    {difficultyWord[p.difficulty]}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

const Figures = () => (
  <section aria-labelledby="figures-title" className="relative grid gap-2 pt-24 lg:grid-cols-12 lg:pt-32">
    <h2 id="figures-title" data-reveal className="text-[clamp(1.5rem,2.8vw,2.5rem)] leading-tight font-semibold tracking-[-0.02em] text-text max-lg:mb-4 max-lg:px-2 lg:absolute lg:top-32 lg:left-[calc(50%+1.25rem)] lg:mt-6">
      Problems, time and rating
    </h2>
    <div data-reveal className={`${tile} flex flex-col justify-between bg-main p-7 text-bg max-lg:min-h-[56vw] lg:col-span-6 lg:h-[70vh]`}>
      <p className="num text-[clamp(2.75rem,6.4vw,6.5rem)] leading-none font-semibold tracking-[-0.04em]">{CATALOG.total.toLocaleString("en")}</p>
      <p className="max-w-[32ch] text-[17px] leading-snug">
        problems: {CATALOG.difficulty.easy} easy, {CATALOG.difficulty.medium} medium, {CATALOG.difficulty.hard} hard and {CATALOG.difficulty.unknown} without a grade yet.
      </p>
    </div>
    <div className="grid grid-cols-2 gap-2 lg:col-span-6 lg:grid-cols-6">
      <div data-reveal style={{ "--i": 1 } as CSSProperties} className={`${tile} flex flex-col justify-between gap-8 bg-text p-6 text-bg lg:col-span-3 lg:mt-[14vh] lg:h-[44vh]`}>
        <p className="num text-[clamp(2.75rem,6.4vw,6.5rem)] leading-none font-semibold tracking-[-0.04em]">30</p>
        <p className="text-[17px] leading-snug">minutes for a duel, or for a free-for-all of three or four players.</p>
      </div>
      <div data-reveal style={{ "--i": 2 } as CSSProperties} className={`${tile} flex flex-col justify-between gap-8 bg-surface-2 p-6 text-text max-lg:mt-8 lg:col-span-3 lg:mt-[26vh] lg:h-[34vh]`}>
        <p className="num text-[clamp(2.75rem,6.4vw,6.5rem)] leading-none font-semibold tracking-[-0.04em]">1200</p>
        <p className="text-[17px] leading-snug">is where every rating starts. Six leagues run from Bronze to Master.</p>
      </div>
    </div>
  </section>
)

const Close = () => (
  <section aria-labelledby="close-title" className="grid gap-2 pt-24 lg:grid-cols-12 lg:pt-32">
    <img
      src="/landing/chess-clock.jpg"
      width={900}
      height={780}
      loading="lazy"
      decoding="async"
      alt="A two-faced chess clock on a wooden table: one dial for each player"
      className={`${tile} h-full min-h-60 w-full object-cover max-lg:hidden lg:col-span-3 lg:-ml-2 lg:w-[calc(100%+0.5rem)] lg:rounded-l-none`}
    />
    <div data-reveal className={`${tile} flex flex-col justify-center gap-5 bg-main p-8 text-bg sm:p-10 max-lg:mx-2 lg:col-span-7 lg:min-h-90`}>
      <h2 id="close-title" className="text-[clamp(1.5rem,2.8vw,2.5rem)] leading-tight font-semibold tracking-[-0.02em]">Start with your first duel</h2>
      <p className="max-w-[46ch] text-[17px] leading-snug">
        Warm up on any problem in Training, or go straight to ranked. Your rating starts at 1200 and settles after ten games.
      </p>
      <div>
        <Link to="/register" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-bg px-6 text-base font-semibold text-text transition hover:bg-sub-alt">
          Create an account
        </Link>
      </div>
    </div>
    <ol data-ui aria-label="Leagues and the rating each starts at" className={`${tile} flex flex-col justify-end gap-1 bg-sub-alt p-4 text-sm max-lg:mx-2 lg:col-span-2 lg:-mr-2 lg:rounded-r-none`}>
      {[...LEAGUES].reverse().map((l) => (
        <li key={l.label} className="flex items-baseline justify-between gap-2">
          <span className="text-text">{l.label}</span>
          <span className="num text-text">{l.at}</span>
        </li>
      ))}
    </ol>
  </section>
)

const WORD = "codebattles"
const BLOCKS = ["bg-main", "bg-accent", "bg-text"]
const HEIGHTS = [78, 92, 64, 100, 70, 86, 96, 60, 82, 74, 90]

const Footer = () => (
  <footer className="pt-24 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pt-32 [&>div:not(:first-child)]:px-2">
    <div role="img" aria-label="codebattles" className="flex h-[22svh] items-end gap-1 lg:h-[34svh]">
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
    <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 text-sm lg:grid-cols-12">
      {[
        { title: "Play", links: [["Training", "/training"], ["Unranked", "/unranked"], ["Ranked", "/ranked"]] },
        { title: "Compete", links: [["Leaderboard", "/leaderboard"]] },
        { title: "Account", links: [["Sign in", "/login"], ["Create an account", "/register"]] },
        { title: "About", links: [["About codebattles", "/about"], ["Security", "/security"]] },
      ].map((col) => (
        <nav key={col.title} aria-label={col.title} className="flex flex-col gap-2 lg:col-span-2">
          <p className="font-medium text-text">{col.title}</p>
          {col.links.map(([label, to]) => (
            <Link key={to} to={to} className="text-sub transition hover:text-text">{label}</Link>
          ))}
        </nav>
      ))}
      <p className="col-span-2 max-w-[60ch] text-sub lg:col-span-4 lg:justify-self-end lg:text-right">
        Problems come from public contest archives: {CATALOG.sources.join(", ")}. Chess clock photograph by Александр Сигачёв, CC0, via{" "}
        <a href="https://commons.wikimedia.org/w/index.php?curid=171827316" className="underline underline-offset-2 hover:text-text">Wikimedia Commons</a>.
      </p>
    </div>
    <div className="mt-12 flex items-center justify-between gap-4 text-sm text-sub">
      <p>© {new Date().getFullYear()} codebattles</p>
      <a href="#top" className="inline-flex min-h-10 items-center rounded-lg bg-sub-alt px-4 font-medium text-text transition hover:bg-surface-2 pointer-coarse:min-h-11">Back to top</a>
    </div>
  </footer>
)

export const LandingPage = () => {
  usePageTitle("")
  const root = useReveal()
  const duel = useDuel()
  return (
    <div ref={root} id="top" className="landing flex min-h-dvh flex-col gap-2 bg-bg p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <TopRow />
      <main className="flex flex-col">
        <Hero duel={duel} />
        <HowItWorks />
        <ProblemBoard />
        <Figures />
        <Close />
      </main>
      <Footer />
    </div>
  )
}
