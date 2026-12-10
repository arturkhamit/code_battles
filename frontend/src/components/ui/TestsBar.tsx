import { useLayoutEffect, useRef } from "react"
import { Icon } from "./Icon"

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"
const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

type TestsBarProps =
  | { state: "running" }
  | { state: "passed" | "failed"; passed: number; total: number }

/**
 * Tests passed out of all, as a staged bar (after dhxwhy's 21st.dev Staged Progress Bar): the track is cut into
 * groups of tests, the fill grows to the share passed, the group with the failing test turns red, and a pill rides
 * the tip. While the judge runs nothing is known yet, so the fill sweeps the track instead.
 */
export const TestsBar = (props: TestsBarProps) => {
  const fill = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const running = props.state === "running"
  const total = running ? 0 : Math.max(1, props.total)
  const passed = running ? 0 : Math.min(total, Math.max(0, props.passed))
  const value = running ? 0 : (passed / total) * 100
  // one segment per test up to 20, then groups of tests, so 100 tests do not become 100 slivers
  const groups = running ? 10 : Math.min(total, 20)
  const failedGroup = props.state === "failed" ? Math.min(groups - 1, Math.floor((passed / total) * groups)) : -1

  useLayoutEffect(() => {
    if (reduced()) return
    const f = fill.current
    const p = pill.current
    if (running) {
      const a = f?.animate?.([{ transform: "translateX(-100%)" }, { transform: "translateX(400%)" }], { duration: 1400, iterations: Infinity, easing: "cubic-bezier(0.4, 0, 0.2, 1)" })
      return () => a?.cancel()
    }
    // a verdict arrives: the fill grows from empty, the pill rolls up into place
    f?.animate?.([{ width: "0%" }, { width: `${value}%` }], { duration: 600, easing: EASE })
    p?.animate?.([{ left: "0%", transform: "translateX(0%)" }, { left: `${value}%`, transform: `translateX(-${value}%)` }], { duration: 600, easing: EASE })
    p?.firstElementChild?.animate?.([{ transform: "translateY(110%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 320, easing: EASE })
  }, [running, value])

  const tone = props.state === "failed" ? "bg-error" : props.state === "passed" ? "bg-main" : "bg-yellow"
  return (
    <div className="flex flex-col gap-1.5">
      {!running && (
        <div className="relative h-6">
          <span
            ref={pill}
            style={{ left: `${value}%`, transform: `translateX(-${value}%)` }}
            className="absolute top-0 inline-flex h-6 overflow-hidden rounded-full bg-surface-3 px-2 text-xs font-medium whitespace-nowrap text-text"
          >
            <span className="num inline-flex items-center gap-1">
              {props.state === "passed" && <Icon name="check" className="h-3 w-3 text-main" />}
              {passed} / {total} tests
            </span>
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label="Tests passed"
        aria-valuemin={0}
        aria-valuemax={running ? undefined : total}
        aria-valuenow={running ? undefined : passed}
        aria-valuetext={running ? "Running the tests" : `${passed} of ${total} tests passed`}
        className="relative h-2 overflow-hidden rounded-full"
      >
        <div className="absolute inset-0 flex gap-0.5" aria-hidden="true">
          {Array.from({ length: groups }, (_, i) => (
            <span key={i} className={`h-full flex-1 rounded-full ${i === failedGroup ? "bg-error/35" : "bg-input-bg"}`} />
          ))}
        </div>
        <div ref={fill} className={`absolute inset-y-0 left-0 rounded-full ${tone} ${running ? "motion-reduce:hidden" : ""}`} style={{ width: running ? "25%" : `${value}%` }} />
      </div>
    </div>
  )
}
