import { useEffect, useRef, useState } from "react"
import { Link, Outlet, useLocation } from "react-router-dom"
import { useAuthContext } from "../../hooks/auth-context"
import { useMyRating } from "../../hooks/my-rating-context"
import { Avatar, Rating } from "../rating/parts"
import { btn, buttonClass } from "../../lib/ui"
import { Fold } from "../ui/Fold"
import { Icon } from "../ui/Icon"
import { MenuButton } from "../ui/MenuButton"
import { Welcome } from "../guide/Welcome"
import { Footer } from "./Footer"
import { Navbar } from "./Navbar"

/** "/" is Training for a signed-in player and the landing for a visitor */
export const Wordmark = () => (
  <Link to="/" className="flex items-center gap-2 rounded-lg">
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
                    {me && <Rating value={me.rating} provisional={me.provisional} className="font-semibold text-text" />}
                  </Link>
                  <button type="button" onClick={() => logout()} className={`${btn.ghost} px-3 max-sm:hidden`} aria-label={`Log out ${username}`}>
                    <Icon name="logout" />
                    Log out
                  </button>
                </>
              )
            )}
            <MenuButton ref={toggleRef} open={menuOpen} onToggle={() => setMenuOpen((o) => !o)} controls="mobile-nav" className="lg:hidden" />
          </div>
        </div>
        <Fold open={menuOpen} className="lg:hidden">
          <nav id="mobile-nav" aria-label="Main" className="border-t border-card-border/60 py-3">
            <p className="mb-2 truncate px-3 text-xs text-sub">
              {signedOut ? "Not signed in" : <>Signed in as {username}{me && <> · rating <Rating value={me.rating} provisional={me.provisional} /></>}</>}
            </p>
            <Navbar vertical onNavigate={() => setMenuOpen(false)} username={username} />
            {username && (
              <button type="button" onClick={() => logout()} className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg border-t border-card-border/60 px-3 text-sm font-medium text-sub hover:text-text sm:hidden">
                <Icon name="logout" />
                Log out
              </button>
            )}
            {signedOut && (
              <Link to="/register" className={`${buttonClass("secondary")} mt-2 w-full`}>Create account</Link>
            )}
          </nav>
        </Fold>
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
