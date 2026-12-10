import { useEffect, useRef, useState } from "react"
import { Link, Outlet, useLocation } from "react-router-dom"
import { useAuthContext } from "../../hooks/auth-context"
import { useMyRating } from "../../hooks/my-rating-context"
import { Avatar, Rating } from "../rating/parts"
import { btn, buttonClass } from "../../lib/ui"
import { Icon } from "../ui/Icon"
import { Welcome } from "../guide/Welcome"
import { Footer } from "./Footer"
import { Navbar } from "./Navbar"

export const Wordmark = () => (
  <Link to="/training" className="flex items-center gap-2 rounded-lg">
    <Icon name="logo" className="h-6 w-6 text-main" />
    <span className="font-mono text-lg font-bold text-text sm:text-xl">codebattles</span>
  </Link>
)

/**
 * Reading and list pages sit in one centred column, as on LeetCode: on a wide monitor nothing runs to the edge.
 * The editor screens (training, a battle) keep the whole width; there every pixel goes to code.
 * The header stays full width everywhere, so its tabs sit in the same place on every page.
 */
export const AppLayout = () => {
  const { auth, logout } = useAuthContext()
  const location = useLocation()
  const workspace = /^\/(battle\/|training)/.test(location.pathname)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(location.pathname)
  if (menuPath !== location.pathname) {
    // a navigation closes the phone menu
    setMenuPath(location.pathname)
    setMenuOpen(false)
  }
  const headerRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const username = auth.status === "authenticated" ? auth.user.username : ""
  const signedOut = auth.status === "anonymous"
  const { me } = useMyRating()

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setMenuOpen(false)
      toggleRef.current?.focus() // the menu is gone: keep the keyboard where it was
    }
    // a tap anywhere outside the header closes the menu (the page keeps the tap)
    const onPointer = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    window.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onPointer)
    }
  }, [menuOpen])

  return (
    <div className={`flex min-h-dvh flex-col bg-bg ${workspace ? "xl:h-dvh" : ""}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-main focus:px-3 focus:py-2 focus:text-bg">
        Skip to content
      </a>
      <header ref={headerRef} className="relative border-b border-card-border/60 px-4 pt-[env(safe-area-inset-top)] sm:px-6">
        {/* the same on every page, so the tabs never move under the mouse */}
        <div className="flex h-14 items-center gap-4">
          <Wordmark />
          <nav aria-label="Main" className="hidden lg:block">
            <Navbar />
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {signedOut ? (
              <>
                <Link to="/login" state={{ from: location.pathname + location.search }} className={buttonClass("ghost")}>Sign in</Link>
                <Link to="/register" className={`${buttonClass("primary")} max-sm:hidden`}>Sign up</Link>
              </>
            ) : (
              username && (
                <>
                  <Link
                    to={`/players/${encodeURIComponent(username)}`}
                    className="hidden max-w-60 min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-sub hover:bg-sub-alt/60 hover:text-text sm:flex"
                    title="My profile"
                    aria-label={me ? `My profile, rating ${me.rating}${me.provisional ? " (provisional)" : ""}` : "My profile"}
                  >
                    <Avatar username={username} />
                    <span className="truncate">{username}</span>
                    {me && <Rating value={me.rating} provisional={me.provisional} className="font-mono text-xs font-bold text-text" />}
                  </Link>
                  <button type="button" onClick={() => logout()} className={`${btn.ghost} px-2 sm:px-3`} aria-label={`Log out ${username}`}>
                    <Icon name="logout" />
                    <span className="hidden sm:inline">Log out</span>
                  </button>
                </>
              )
            )}
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className={`${btn.ghost} px-2 lg:hidden`}
            >
              {/* the icon turns a quarter as it swaps, on a slight overshoot (as on arturkhamitov.online) */}
              <span className={`grid transition-transform duration-[350ms] ease-[cubic-bezier(.3,1.4,.5,1)] motion-reduce:transition-none ${menuOpen ? "rotate-90" : ""}`}>
                <Icon name={menuOpen ? "x" : "menu"} className="h-5 w-5" />
              </span>
            </button>
          </div>
        </div>
        {/* the menu unfolds: its row grows from 0fr to 1fr while the content fades up 8px, a beat later (the fold on arturkhamitov.online) */}
        <div
          className={`grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none lg:hidden ${menuOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
          inert={!menuOpen}
        >
          <div className="min-h-0 overflow-hidden">
          <nav
            id="mobile-nav"
            aria-label="Main"
            className={`border-t border-card-border/60 py-3 transition-[opacity,transform] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${menuOpen ? "translate-y-0 opacity-100 delay-[80ms]" : "translate-y-2 opacity-0"}`}
          >
            <p className="mb-2 truncate px-3 text-xs text-sub">
              {signedOut ? "Not signed in" : <>Signed in as {username}{me && <> · rating <Rating value={me.rating} provisional={me.provisional} /></>}</>}
            </p>
            <Navbar vertical onNavigate={() => setMenuOpen(false)} username={username} />
            {signedOut && (
              <Link to="/register" className={`${buttonClass("secondary")} mt-2 w-full`}>Create account</Link>
            )}
          </nav>
          </div>
        </div>
      </header>

      <main id="main" className={`flex w-full flex-1 flex-col gap-4 px-4 py-4 sm:px-6 ${workspace ? "xl:min-h-0" : "mx-auto max-w-[79rem] sm:py-6"}`}>
        <Outlet />
      </main>

      {/* the editor screens fill the window; their footer would sit one scroll below it */}
      {!workspace && <Footer />}
      <Welcome />
    </div>
  )
}
