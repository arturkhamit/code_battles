import { Children, Fragment, type CSSProperties, type ReactNode } from "react"

/**
 * Text that comes into focus word by word, like the bio on arturkhamitov.online. For headings and short copy:
 * a long text split into words is hard to search and select. Elements among the children are left as they are.
 */
export const Words = ({ children }: { children: ReactNode }) => {
  // "{n} problems" arrives as two strings: join neighbours first, or a word could be cut in half
  const parts = Children.toArray(children).reduce<ReactNode[]>((all, part) => {
    const text = typeof part === "number" ? String(part) : part
    const before = all.at(-1)
    if (typeof text === "string" && typeof before === "string") all[all.length - 1] = before + text
    else all.push(text)
    return all
  }, [])
  let n = 0
  return parts.map((part, i) => (
    <Fragment key={i}>
      {typeof part === "string"
        ? part.split(/(\s+)/).map((word, k) =>
            word.trim() ? (
              <span key={k} className="word" style={{ "--w": n++ } as CSSProperties}>
                {word}
              </span>
            ) : (
              word
            ),
          )
        : part}
    </Fragment>
  ))
}
