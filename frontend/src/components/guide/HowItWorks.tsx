import type { Guide } from "../../hooks/use-guide"
import { Button } from "../ui/Button"

/** Runs the tour of the tab again. Nothing for visitors without an account or with guides off. */
export const HowItWorks = ({ guide }: { guide: Guide }) =>
  guide.available ? (
    <Button variant="ghost" size="sm" icon="help" disabled={!guide.ready} onClick={guide.start}>
      How it works
    </Button>
  ) : null
