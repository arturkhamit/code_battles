// The public landing page shows the catalogue without an account, and /api/tasks needs one, so this is a
// snapshot of the imported dataset (backend/tests/tests.json, 1,000 problems).
// shortcut: counts are fixed at import time; read them from a public facets endpoint if one is added.

import type { Difficulty } from "../types/task"

export const CATALOG = {
  total: 1000,
  sources: ["Codeforces", "Aizu", "AtCoder", "HackerEarth", "CodeChef"],
  difficulty: { easy: 119, medium: 245, hard: 274, unknown: 362 },
} as const

export type BoardProblem = {
  id: number
  name: string
  source: string
  difficulty: Exclude<Difficulty, "unknown">
  cfRating: number
  timeLimitS: number
  /** the first sentence of the statement */
  lead: string
}

/** Real rows of the catalogue (ids and limits as imported). */
export const BOARD: BoardProblem[] = [
  { id: 11, name: "Minimum Integer", source: "Codeforces", difficulty: "easy", cfRating: 1000, timeLimitS: 1, lead: "Given l, r and d, find the smallest positive x divisible by d that does not lie in [l, r]." },
  { id: 15, name: "Add on a Tree", source: "Codeforces", difficulty: "medium", cfRating: 1600, timeLimitS: 1, lead: "Decide whether any configuration of real numbers on the edges of a tree can be reached by adding along leaf-to-leaf paths." },
  { id: 8, name: "Trips", source: "Codeforces", difficulty: "hard", cfRating: 2200, timeLimitS: 2, lead: "Each morning two people become friends; every evening find the largest group in which everyone has at least k friends." },
  { id: 9, name: "Phone Numbers", source: "Codeforces", difficulty: "easy", cfRating: 800, timeLimitS: 2, lead: "From n digit cards, make as many 11-digit phone numbers of the form 8xxxxxxxxxx as you can." },
  { id: 16, name: "Restore Permutation", source: "Codeforces", difficulty: "medium", cfRating: 1900, timeLimitS: 2, lead: "For each position you know the sum of earlier smaller elements; restore the permutation." },
  { id: 12, name: "Isolation", source: "Codeforces", difficulty: "hard", cfRating: 2900, timeLimitS: 3, lead: "Count the ways to cut an array into segments where at most k values appear exactly once." },
  { id: 18, name: "The Feast and the Bus", source: "Codeforces", difficulty: "medium", cfRating: 1800, timeLimitS: 2, lead: "Carry every team to the feast on one bus of any size with the fewest seat-trips." },
  { id: 21, name: "Moving Points", source: "Codeforces", difficulty: "medium", cfRating: 1900, timeLimitS: 2, lead: "Sum, over all pairs of moving points, the smallest distance they ever reach." },
  { id: 7, name: "Cycle sort", source: "Codeforces", difficulty: "hard", cfRating: 3100, timeLimitS: 2, lead: "Sort the array with cyclic shifts of chosen positions, using the fewest operations within a total length budget." },
]

/** The hero duel: task 9. Both programs were run on all 84 judged tests (3 public, 81 generated). */
export const DUEL = {
  problem: BOARD[3],
  tests: 84,
  /** the three public tests of task 9, as imported */
  publicTests: [
    { input: "22\n0011223344556677889988", expected: "2" },
    { input: "11\n00000000008", expected: "1" },
    { input: "11\n31415926535", expected: "0" },
  ],
  /** the same solution in both judged languages */
  you: {
    python: ["n = int(input())", "s = input()", "# each needs 11 cards and an 8", 'print(min(s.count("8"), n // 11))'],
    cpp: [
      "#include <bits/stdc++.h>",
      "using namespace std;",
      "int main() {",
      "    int n; string s; cin >> n >> s;",
      "    long eights = count(s.begin(), s.end(), '8');",
      "    cout << min(eights, n / 11L);",
      "}",
    ],
  },
  /** both programs, run on a test's input: the same arithmetic as the Python above */
  answer: (input: string) => {
    const [n, digits = ""] = input.split("\n")
    return String(Math.min([...digits].filter((c) => c === "8").length, Math.floor(Number(n) / 11)))
  },
  rivalAnswer: (input: string) => String(Math.floor(Number(input.split("\n")[0]) / 11)),
  rival: {
    // forgets that every number needs an 8: wrong on public test 3 ("31415926535" has no 8, answer 0)
    failsOn: 3,
  },
  durationS: 30 * 60,
} as const
