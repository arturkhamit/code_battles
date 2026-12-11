import { Fragment, type ReactNode } from "react"

/*
 * The catalog's statements carry their formulas three ways: bare in the text (a_1, 10^{9}, \leq), between $ signs
 * (Aizu, often machine-translated into "\ leq" and "10 ^ 5"), and a few as whole LaTeX arrays. Most have no delimiters,
 * so a LaTeX library would not find them. This reads all three and builds elements, never HTML strings.
 */

const SYMBOLS: Record<string, string> = {
  le: "≤", leq: "≤", lt: "<", ge: "≥", geq: "≥", gt: ">", ne: "≠", neq: "≠", equiv: "≡", approx: "≈", in: "∈",
  cdot: "⋅", times: "×", pm: "±", oplus: "⊕", cap: "∩", cup: "∪", to: "→", rightarrow: "→", infty: "∞",
  dots: "…", ldots: "…", cdots: "⋯", vdots: "⋮", sum: "∑", prod: "∏", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
  lvert: "|", rvert: "|", left: "", right: "", quad: " ",
  max: "max", min: "min", gcd: "gcd", log: "log", mod: "mod", bmod: "mod",
}
const SPACED = new Set(["le", "leq", "lt", "ge", "geq", "gt", "ne", "neq", "equiv", "approx", "in", "times", "oplus", "cap", "cup", "to", "rightarrow", "mod", "bmod"])
const UPRIGHT = new Set(["mbox", "text", "mathrm", "textbf", "operatorname"])
const FUNCTIONS = new Set(["max", "min", "gcd", "log", "mod", "sin", "cos", "lcm"])
const COMMANDS = [...Object.keys(SYMBOLS), "frac", "pmod", "sqrt"].sort((a, b) => b.length - a.length)

const LOOSE_COMMAND = new RegExp(String.raw`\\ +(?=(?:${COMMANDS.join("|")})(?![A-Za-z]))`, "g")
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/y
const URL = /<?(https?:\/\/[^\s<>]*[^\s<>.,;:!?)])>?/y
const QUOTED = /``([^`\n]+?)''/y
const SYMBOL_QUOTED = /`([^`'\s]{1,3})'/y
const CODE = /`([^`\n]+)`/y
const DISPLAY = /\${3}([\s\S]+?)\${3}/y
const INLINE = /\$([^$\n]+)\$/y
const BOLD = /\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*/y
const ARRAY = /\\begin\{array\}(?:\{[^}]*\})?([\s\S]*?)\\end\{array\}/y
const PROSE = /[a-z]{3,} [a-z]{2,}/i
const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&nbsp;": " " }

type Mode = "text" | "math"

const match = (re: RegExp, s: string, i: number) => {
  re.lastIndex = i
  return re.exec(s)
}

/** A {group}, a \command or one character, as a LaTeX argument is read. */
const readArg = (s: string, from: number): [string, number] => {
  let i = from
  while (s[i] === " ") i++
  if (s[i] === "{") {
    let depth = 0
    for (let j = i; j < s.length; j++) {
      if (s[j - 1] === "\\") continue
      if (s[j] === "{") depth++
      else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1]
    }
  }
  const command = match(/\\[A-Za-z]+/y, s, i)
  return command ? [command[0], i + command[0].length] : [s.slice(i, i + 1), Math.min(i + 1, s.length)]
}

/**
 * In plain text _ and ^ are also ordinary characters (sender_name, x ^ y as xor, "print x^y^z"),
 * so a script is only read where it looks like one.
 */
const readTextScript = (s: string, i: number, last: number): [string, number] | null => {
  const sup = s[i] === "^"
  const group = match(/\s?\{/y, s, i + 1)
  if (group) {
    const arg = readArg(s, i + 1)
    return arg[1] > i + 2 && s[arg[1] - 1] === "}" ? arg : null
  }
  // machine-translated powers: "10 ^ 9", "(a - b) ^ 2"; "x ^ y" stays, there it is xor
  const spaced = sup && /[\d)] $/.test(s.slice(0, i)) ? match(/ (\d+)(?![\w.])/y, s, i + 1) : null
  if (spaced) return [spaced[1], i + 1 + spaced[0].length]
  const base = /[A-Za-z0-9]+$/.exec(s.slice(last, i))?.[0] ?? ""
  const before = s[i - 1] ?? ""
  if (!base && !/[)\]}|']/.test(before)) return null
  if (before === "}" && /[A-Za-z]/.test(s[i + 1] ?? "")) return [s[i + 1], i + 2]
  if (sup) {
    const m = match(/-?\d+(?![A-Za-z])|-?\d+(?=[A-Za-z]{3})|[A-Za-z]{1,2}\d{0,2}(?![A-Za-z0-9])/y, s, i + 1)
    if (!m || /^\^|^\)\^[a-z]/.test(s.slice(i + 1 + m[0].length)) || /\^[a-z]*\)?$/.test(s.slice(last, i))) return null
    return [m[0], i + 1 + m[0].length]
  }
  const start = i - base.length
  if (s[start - 1] === "_" && start > last) return null
  const m = match(/\d+|[A-Za-z][A-Za-z0-9]*/y, s, i + 1)
  if (!m) return null
  const end = i + 1 + m[0].length
  const short = /^\d+$/.test(m[0]) || m[0].length === 1 || (base.length <= 1 && m[0].length <= 3)
  return short && s[end] !== "_" ? [m[0], end] : null
}

/** A lone letter is a variable, unless it is the article "a", "I", an abbreviation, a quoted letter or a unit. */
const isVariable = (s: string, i: number) => {
  const letter = s[i]
  const before = s.slice(Math.max(0, i - 2), i)
  const after = s.slice(i + 1, i + 4)
  if (/^[_^[]/.test(after)) return true
  if (/[A-Za-z0-9'"`’./\\&]$/.test(before) || /^(['"`’/+#]|\.[A-Za-z]|-(?!th|st|nd|rd|\d| )[A-Za-z])/.test(after)) return false
  if (/\d $/.test(before) || (/\. $/.test(before) && after[0] === ".")) return false
  return /[aAI]/.test(letter) ? /[≤≥<>=≠+⋅]\s?$/.test(before) || /^ ?[≤≥<=≠⋅]/.test(after) : true
}

const Variable = ({ children }: { children: ReactNode }) => <var className="italic">{children}</var>

const Scripts = ({ sub, sup }: { sub?: ReactNode; sup?: ReactNode }) =>
  sub !== undefined && sup !== undefined ? (
    <span className="ml-px inline-flex flex-col align-middle text-[0.7em] leading-[1.25]">
      <sup className="static text-[1em] leading-[inherit]">{sup}</sup>
      <sub className="static text-[1em] leading-[inherit]">{sub}</sub>
    </span>
  ) : sup !== undefined ? (
    <sup className="text-[0.72em]">{sup}</sup>
  ) : (
    <sub className="text-[0.72em]">{sub}</sub>
  )

const ArrayTable = ({ body, links }: { body: string; links: boolean }) => {
  const rows = body
    .split(/\\{2,3}/)
    .map((r) => r.replace(/\\?hline\b/g, "").trim())
    .filter(Boolean)
  return (
    <span className="my-2 inline-block max-w-full overflow-x-auto rounded-lg border border-card-border align-middle">
      <table className="text-sm">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-card-border not-first:border-t">
              {row.split(/(?<!\\)&/).map((cell, c) => (
                <td key={c} className="border-card-border px-3 py-1.5 not-first:border-l">{parse(cell.trim(), /^\s*[A-Za-z]\s*$/.test(cell) ? "math" : "text", links)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </span>
  )
}

const parse = (source: string, mode: Mode, links: boolean): ReactNode => {
  // NFC joins "=" with a combining slash into ≠; relations get one space on each side ("1≤ n" in the source)
  let s = source.normalize("NFC").replace(LOOSE_COMMAND, "\\").replace(/\\neq?(?![A-Za-z])/g, "≠").replace(/(?<=\S) *([≤≥≠≡⋅]) *(?=\S)/g, " $1 ")
  if (mode === "math") s = s.replace(/\s*([_^])\s*/g, "$1").replace(/\s+/g, " ").trim()
  const out: ReactNode[] = []
  const push = (node: ReactNode) => {
    const before = out.at(-1)
    if (typeof node === "string" && typeof before === "string") out[out.length - 1] = before + node
    else if (node !== "") out.push(node)
  }
  let i = 0
  let last = 0 // where the latest script ended: "c_0c_1" starts a new base there

  while (i < s.length) {
    const ch = s[i]

    if (mode === "text") {
      let m: RegExpExecArray | null
      if (ch === "[" && (m = match(LINK, s, i))) {
        push(links ? <a href={m[2]} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">{m[1]}</a> : m[1])
        i += m[0].length
        continue
      }
      if ((ch === "h" || ch === "<") && (m = match(URL, s, i))) {
        push(links ? <a href={m[1]} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 [overflow-wrap:anywhere] hover:underline">{m[1]}</a> : m[1])
        i += m[0].length
        continue
      }
      if (ch === "<" && s.startsWith("<image>", i)) {
        push(<span className="rounded bg-input-bg px-1.5 py-0.5 text-[0.8em] text-sub" title="The problem archive has no pictures">picture missing</span>)
        i += 7
        continue
      }
      if (ch === "`" && (m = match(QUOTED, s, i))) {
        push(`“${m[1]}”`)
        i += m[0].length
        continue
      }
      if (ch === "`" && (m = match(SYMBOL_QUOTED, s, i))) {
        push(`‘${m[1]}’`)
        i += m[0].length
        continue
      }
      if (ch === "`" && (m = match(CODE, s, i))) {
        push(<code className="rounded bg-input-bg px-1 py-0.5 font-mono text-[0.88em] text-text">{m[1]}</code>)
        i += m[0].length
        continue
      }
      if (ch === "$" && (m = match(DISPLAY, s, i))) {
        const lines = m[1].includes("\\begin") ? [m[1]] : m[1].split(/\\{2,3}(?=\s|$)/).filter((l) => l.trim())
        push(
          <span className="my-2 block overflow-x-auto text-center">
            {lines.map((line, k) => <span key={k} className="block">{parse(line, "math", links)}</span>)}
          </span>,
        )
        i += m[0].length
        continue
      }
      // "$ A and the price of the toppings is $" is money twice, not a formula
      if (ch === "$" && (m = match(INLINE, s, i)) && !PROSE.test(m[1].replace(/\\[A-Za-z]+/g, "")) && !/=\s*$/.test(m[1])) {
        push(<span>{parse(m[1], "math", links)}</span>)
        i += m[0].length
        continue
      }
      if (ch === "*" && !/\w/.test(s[i - 1] ?? "") && (m = match(BOLD, s, i))) {
        push(<strong className="font-semibold text-text">{parse(m[1], "text", links)}</strong>)
        i += m[0].length
        continue
      }
      if (ch === "&" && (m = match(/&(?:lt|gt|amp|quot|nbsp);/y, s, i))) {
        push(ENTITIES[m[0]])
        i += m[0].length
        continue
      }
      if ((ch === "<" || ch === ">") && s[i + 1] === "=" && /[\w)\]]\s*$/.test(s.slice(Math.max(0, i - 3), i)) && /^\s*[\w(-]/.test(s.slice(i + 2, i + 5))) {
        push(ch === "<" ? "≤" : "≥")
        i += 2
        continue
      }
    }

    if (ch === "\\") {
      const array = match(ARRAY, s, i)
      if (array) {
        push(<ArrayTable body={array[1]} links={links} />)
        i += array[0].length
        continue
      }
      const name = match(/\\([A-Za-z]+)/y, s, i)?.[1]
      if (name) {
        const next = i + name.length + 1
        if (name === "frac") {
          const [top, a] = readArg(s, next)
          const [bottom, b] = readArg(s, a)
          push(
            <span className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.85em] leading-tight">
              <span className="px-1">{parse(top, "math", links)}</span>
              <span className="sr-only">/</span>
              <span className="self-stretch border-t border-current px-1 text-center">{parse(bottom, "math", links)}</span>
            </span>,
          )
          i = last = b
          continue
        }
        if (name === "pmod") {
          const [arg, end] = readArg(s, next)
          push(<>(mod {parse(arg, "math", links)})</>)
          i = last = end
          continue
        }
        if (name === "underline" || name === "overline" || name === "sqrt" || name === "xrightarrow" || name === "mathit" || UPRIGHT.has(name)) {
          const [arg, end] = readArg(s, next)
          if (UPRIGHT.has(name)) push(arg)
          else if (name === "mathit") push(<Variable>{arg}</Variable>)
          else if (name === "underline") push(<span className="underline underline-offset-4">{parse(arg, mode, links)}</span>)
          else if (name === "overline") push(<span className="overline">{parse(arg, "math", links)}</span>)
          else if (name === "sqrt") push(<>√<span className="overline">{parse(arg, "math", links)}</span></>)
          else push(<> <span className="text-[0.8em] text-sub">{arg.trim()}</span> → </>)
          i = last = end
          continue
        }
        if (name in SYMBOLS) {
          const spaced = SPACED.has(name)
          push(`${spaced && i > 0 && !/\s/.test(s[i - 1]) ? " " : ""}${SYMBOLS[name]}${spaced && next < s.length && !/\s/.test(s[next]) ? " " : ""}`)
          i = next
          continue
        }
      }
      const escaped = match(/\\{1,2}([{}_%&#$[\]…])/y, s, i)
      if (escaped) {
        push(escaped[1])
        i += escaped[0].length
        continue
      }
      const space = match(/\\[ ;:,]/y, s, i)
      if (space) {
        push(" ")
        i += 2
        continue
      }
    }

    if (ch === "_" || ch === "^") {
      const read = (at: number) => (mode === "math" ? readArg(s, at + 1) : readTextScript(s, at, last))
      const first = read(i)
      if (first) {
        let [, end] = first
        const before = out.at(-1)
        if (ch === "^" && typeof before === "string" && before.endsWith(" ")) out[out.length - 1] = before.trimEnd()
        const parts: { sub?: ReactNode; sup?: ReactNode } = { [ch === "_" ? "sub" : "sup"]: parse(first[0], "math", links) }
        const other = ch === "_" ? "^" : "_"
        if (s[end] === other) {
          const second = mode === "math" || s[end + 1] === "{" || s[end - 1] === "}" ? readArg(s, end + 1) : readTextScript(s, end, end - first[0].length)
          if (second) {
            parts[other === "_" ? "sub" : "sup"] = parse(second[0], "math", links)
            end = second[1]
          }
        }
        const base = out.at(-1)
        if (parts.sub !== undefined && parts.sup !== undefined && typeof base === "string") {
          // the limits stay on the line of their ∑
          out[out.length - 1] = base.slice(0, -1)
          push(<span className="whitespace-nowrap">{base.slice(-1)}<Scripts {...parts} /></span>)
        } else push(<Scripts {...parts} />)
        i = last = end
        continue
      }
    }

    if (mode === "math" && (ch === "{" || ch === "}")) {
      i++
      continue
    }

    const word = match(/[A-Za-z]+/y, s, i)?.[0]
    if (word) {
      const variable = mode === "math" ? !FUNCTIONS.has(word) : word.length === 1 && isVariable(s, i)
      push(variable ? <Variable>{word}</Variable> : word)
      i += word.length
      continue
    }
    // Inter's web subset has no ≠ and the browser would build it from "=" and a misplaced slash
    push(ch === "≠" ? <span style={{ fontFamily: "Arial, sans-serif" }}>≠</span> : ch)
    i++
  }
  return out.map((node, k) => <Fragment key={k}>{node}</Fragment>)
}

/** One run of statement text with its formulas, code and links drawn. `links` off: inside a button or another link. */
export const MathText = ({ children, links = true }: { children: string; links?: boolean }) => parse(children, "text", links)
