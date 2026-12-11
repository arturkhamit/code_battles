import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { Wordmark } from "../components/layout/AppLayout"
import { FloatingCard } from "../components/layout/FloatingCard"
import { useAuthContext } from "../hooks/auth-context"
import { usePageTitle } from "../hooks/use-page-title"
import { buttonClass } from "../lib/ui"
import { Badge } from "../components/ui/Badge"
import { Icon, type IconName } from "../components/ui/Icon"
import { Words } from "../components/ui/Words"

const Prose = ({ title, children }: { title: string; children: ReactNode }) => {
  usePageTitle(title)
  return (
    <FloatingCard className="mx-auto w-full max-w-2xl">
      <h1 className="mb-4 text-2xl leading-8 font-semibold text-text"><Words>{title}</Words></h1>
      <div className="flex flex-col gap-3 text-read text-text/90 [&_h2]:mt-3 [&_h2]:font-semibold [&_h2]:text-text">{children}</div>
    </FloatingCard>
  )
}

const ComingSoon = ({ title, text, icon }: { title: string; text: string; icon: IconName }) => {
  usePageTitle(title)
  return (
    <FloatingCard className="mx-auto w-full max-w-xl items-start gap-3">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-2 text-accent">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <Badge>Coming soon</Badge>
      <h1 className="text-2xl leading-8 font-semibold text-text"><Words>{title}</Words></h1>
      <p className="text-read text-sub"><Words>{text}</Words></p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link to="/unranked" className={buttonClass("primary")}>Play an unranked battle</Link>
        <Link to="/training" className={buttonClass("secondary")}>Train on problems</Link>
      </div>
    </FloatingCard>
  )
}

export const SuggestionsPage = () => (
  <ComingSoon icon="book" title="Task suggestions" text="Proposing your own problems is planned. For now the catalog holds the code_contests problem set." />
)

export const AboutPage = () => (
  <Prose title="About codebattles">
    <p><Words>codebattles is a place to practise competitive programming and to race other people on the same problem.</Words></p>
    <h2><Words>Training</Words></h2>
    <p><Words>Pick any of the problems in the catalog, read the statement and examples, and submit Python 3 or C++ code. The judge runs it against the public and hidden tests and tells you which test failed.</Words></p>
    <h2><Words>Battles</Words></h2>
    <p><Words>Create a 1v1 duel or a group battle on a task, share the invite link, and start when everyone is in. The first player whose code passes every test wins; when time runs out with no accepted solution, the battle is a draw. Anyone with the link can watch.</Words></p>
    <h2><Words>Problems</Words></h2>
    <p><Words>The tasks come from the public code_contests dataset (Codeforces, CodeChef, AtCoder and others), with their original limits and difficulty ratings.</Words></p>
  </Prose>
)

export const SecurityPage = () => (
  <Prose title="Security">
    <p><Words>How this site treats your account and your code.</Words></p>
    <h2><Words>Accounts</Words></h2>
    <p><Words>Passwords are stored only as salted hashes. Sign-in uses short-lived access tokens that are refreshed in the background; logging out revokes the refresh token.</Words></p>
    <h2><Words>Your code</Words></h2>
    <p><Words>Submissions run in an isolated sandbox with no network access and with time and memory limits. Hidden tests never leave the server: a failed hidden test is reported by its number only.</Words></p>
    <h2><Words>Limits</Words></h2>
    <p><Words>Sign-in, sign-up, submissions and battle actions are rate-limited to keep the judge fair. If you hit a limit, the page tells you how long to wait.</Words></p>
    <h2><Words>Reporting a problem</Words></h2>
    <p><Words>If you find a vulnerability, please report it privately to the people who run this site rather than in a public channel.</Words></p>
  </Prose>
)

export const NotFoundPage = () => {
  usePageTitle("Page not found")
  const { auth } = useAuthContext()
  const signedIn = auth.status === "authenticated"
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg p-6 text-center">
      <Wordmark />
      <div className="flex max-w-md flex-col items-center gap-2">
        <p className="num text-5xl font-semibold tracking-tight text-sub">404</p>
        <h1 className="text-2xl leading-8 font-semibold text-text"><Words>This page does not exist</Words></h1>
        <p className="text-sm text-sub"><Words>The link may be mistyped, or the page has moved. Battle links look like /battle/42.</Words></p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to={signedIn ? "/training" : "/login"} className={buttonClass("primary")}>
          {signedIn ? "Go to training" : "Sign in"}
        </Link>
        {signedIn && <Link to="/unranked" className={buttonClass("secondary")}>Open lobbies</Link>}
      </div>
    </div>
  )
}
