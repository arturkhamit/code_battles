import type { GuideId } from "../../lib/onboarding"

/** target: the data-tour="..." of an element on the page; a step without one is a card in the middle. */
export type TourStep = {
  target?: string
  /** shown in the middle when its target is not on the page, instead of being skipped */
  keep?: boolean
  title: string
  body: string
}

export type TourId = Exclude<GuideId, "welcome">

// A step whose target is not on the page (another state of it) is skipped.
export const TOURS: Record<TourId, TourStep[]> = {
  ranked: [
    {
      target: "ranked-mode",
      title: "Pick a mode",
      body: "Duel is one against one. Free for all puts 3 or 4 players on the same task.",
    },
    {
      target: "ranked-find",
      title: "Find a match",
      body: "Press Find match to join the queue. You can cancel the search at any time, and the battle opens by itself when a match is found.",
    },
    {
      title: "How a ranked battle is won",
      body: "Everyone solves the same task, and the first to submit a solution that passes all the tests wins. In a duel, leaving a running battle for more than 60 seconds loses it; in a free-for-all, leaving puts you last.",
    },
    {
      target: "ranked-rating",
      title: "Your rating",
      body: "Your Elo rating and league. Everyone starts at 1200, and the bar shows how far you are from the next league.",
    },
    {
      target: "ranked-recent",
      title: "Recent matches",
      body: "Your latest ranked games and how each one changed your rating.",
    },
  ],
  unranked: [
    {
      target: "unranked-task",
      title: "Choose a task",
      body: "Browse the catalog, roll a random task or type a task ID. Read statement shows the task before you commit.",
    },
    {
      target: "unranked-rules",
      title: "Set the rules",
      body: "Choose a 1v1 duel or a group battle, how many minutes it lasts, and whether it is private. Private battles are not listed in open lobbies.",
    },
    {
      target: "unranked-create",
      title: "Create and share",
      body: "After you create the battle, share its invite link. Press Start when your players have joined. Your rating does not change.",
    },
    {
      target: "unranked-join",
      keep: true, // on phones it is behind its tab
      title: "Join a battle",
      body: "Paste a battle ID, code or link to join a friend, or take a seat in one of the open lobbies.",
    },
  ],
  leaderboard: [
    {
      target: "leaderboard-list",
      title: "The ranking",
      body: "Players are ordered by rating. You appear here after 3 ranked games. Click a name to open that player's profile.",
    },
    {
      target: "leaderboard-filters",
      title: "Find players",
      body: "Search by username or narrow the list to one league.",
    },
    {
      target: "leaderboard-me",
      title: "Your place",
      body: "Your own place is shown here. If you are not on the list yet, play 3 ranked games.",
    },
  ],
  training: [
    {
      target: "training-filters",
      title: "Find a problem",
      body: "Search by name or number, and filter by difficulty, tags and more.",
    },
    {
      target: "training-list",
      title: "Pick a problem",
      body: "Select a problem to read its statement.",
    },
    {
      target: "training-editor",
      keep: true, // on phones the editor opens only with a problem
      title: "Solve it",
      body: "Write your solution in the editor and submit it. The tests run right away and you see the verdict.",
    },
    {
      target: "training-battle",
      title: "Play it as a battle",
      body: "Pick this problem for an unranked battle to race your friends on it.",
    },
  ],
}
