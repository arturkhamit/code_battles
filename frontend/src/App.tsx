import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import { AuthProvider } from "./hooks/auth-provider"
import { MyRatingProvider } from "./hooks/my-rating-provider"
import { AuthGuard } from "./components/AuthGuard"
import { useAuthContext } from "./hooks/auth-context"
import { LandingPage } from "./pages/LandingPage"
import { AppLayout } from "./components/layout/AppLayout"
import { LoginPage } from "./pages/LoginPage"
import { RegisterPage } from "./pages/RegisterPage"
import { TrainingPage } from "./pages/TrainingPage"
import { BattlePage } from "./pages/BattlePage"
import { JoinPage } from "./pages/JoinPage"
import { UnrankedPage } from "./pages/UnrankedPage"
import { AboutPage, NotFoundPage, SecurityPage, SuggestionsPage } from "./pages/InfoPages"
import { LeaderboardPage } from "./pages/LeaderboardPage"
import { PlayerPage } from "./pages/PlayerPage"
import { RankedPage } from "./pages/RankedPage"

/** "/": the front page for visitors, Training for a signed-in player (nothing while the session loads, so no flash of the landing). */
const Home = () => {
  const { auth } = useAuthContext()
  if (auth.status === "loading") return null
  return auth.status === "authenticated" ? <Navigate to="/training" replace /> : <LandingPage />
}

export const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <MyRatingProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<Home />} />

          <Route element={<AppLayout />}>
            {/* readable without an account (a shared link); the pages ask for a sign-in where it matters */}
            <Route path="/ranked" element={<RankedPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/players/:username" element={<PlayerPage />} />

            <Route element={<AuthGuard />}>
              <Route path="/training" element={<TrainingPage />} />
              <Route path="/unranked" element={<UnrankedPage />} />
              <Route path="/battle/:id" element={<BattlePage />} />
              <Route path="/join/:code" element={<JoinPage />} />
              <Route path="/suggestions" element={<SuggestionsPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/security" element={<SecurityPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MyRatingProvider>
    </AuthProvider>
  </BrowserRouter>
)
