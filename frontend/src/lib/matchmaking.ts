import { CONFIG } from "../config"
import type { QueueMode, QueueStatus } from "../types/matchmaking"
import { authFetch } from "./token-store"

const url = `${CONFIG.DJANGO_URL}/api/matchmaking/queue/`

export const joinQueue = (mode: QueueMode) =>
  authFetch<QueueStatus>(url, { method: "POST", body: JSON.stringify({ mode }) })

/** Every poll is also the ticket's heartbeat: no polls for 20 s and the server drops the ticket. */
export const pollQueue = () => authFetch<QueueStatus>(url)

export const leaveQueue = () => authFetch<QueueStatus>(url, { method: "DELETE" })
