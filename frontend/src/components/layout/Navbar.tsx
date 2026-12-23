import { NavLink } from "react-router-dom"
import { Icon, type IconName } from "../ui/Icon"

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: "/training", label: "Training", icon: "book" },
  { to: "/unranked", label: "Unranked", icon: "lightning" },
  { to: "/ranked", label: "Ranked", icon: "swords" },
  { to: "/leaderboard", label: "Leaderboard", icon: "trophy" },
]

export const Navbar = ({ vertical = false, onNavigate, username }: { vertical?: boolean; onNavigate?: () => void; username?: string }) => (
  <ul className={vertical ? "flex flex-col gap-1" : "flex items-center gap-1"}>
    {(vertical && username ? [...tabs, { to: `/players/${encodeURIComponent(username)}`, label: "My profile", icon: "user" as const }] : tabs).map((tab) => (
      <li key={tab.to}>
        <NavLink
          to={tab.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex min-h-10 items-center gap-2 rounded-lg pointer-coarse:min-h-11 px-3 text-sm font-medium transition-colors ${
              isActive ? "bg-sub-alt text-text" : "text-sub hover:bg-sub-alt/60 hover:text-text"
            }`
          }
        >
          <Icon name={tab.icon} />
          {tab.label}
        </NavLink>
      </li>
    ))}
  </ul>
)
