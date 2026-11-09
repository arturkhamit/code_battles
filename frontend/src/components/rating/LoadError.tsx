import type { ApiError } from "../../lib/api"
import { isUnavailable } from "../../lib/ratings"
import { Badge } from "../ui/Badge"
import { EmptyState } from "../ui/EmptyState"
import { ErrorState } from "../ui/ErrorState"

/** A rating request failed. 404/5xx means the feature is off on the server (a rollback): say "coming soon", not "broken". */
export const LoadError = ({ error, what, onRetry }: { error: ApiError; what: string; onRetry?: () => void }) =>
  isUnavailable(error) ? (
    <EmptyState icon="chart" title={`${what} is coming soon`}>
      <Badge className="mb-2">Coming soon</Badge>
      <p>It is not available right now. Training and unranked battles work as usual.</p>
    </EmptyState>
  ) : (
    <ErrorState message={error.message} onRetry={onRetry} />
  )
