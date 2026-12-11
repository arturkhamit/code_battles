export type Block =
  | { kind: "heading"; text: string }
  | { kind: "text"; text: string }
  | { kind: "list"; start: number | null; items: string[] }
  /** an input layout: lines kept as they are, formulas inside still drawn */
  | { kind: "format"; text: string }
  /** samples left in the text: shown as they are */
  | { kind: "raw"; text: string }

// statements are plain text with these headings on lines of their own
const HEADING = /^(problem( statement)?|(input|output)( format)?|examples?|notes?|constraints|explanation|interaction|scoring|subtasks?|samples?( (input|output))?( \d+)?)\s*:?$/i
const SAMPLE = /^(examples?|samples?)\b/i
const LEADS_TO_FORMAT = /\b(formats?|follows|following|form)\b[^\n]{0,20}[:.]\s*$/i
// four words in a row is a sentence, not an input layout
const SENTENCE = /[a-z]{2,} [a-z]{2,} [a-z]{2,} [a-z]{2,}/i
const BULLET = /^\s*[*•]\s+(?![*\s])/
const NUMBERED = /^\s+(\d+)\.\s+/

const splitLines = (text: string): Block[] => {
  const blocks: Block[] = []
  for (const line of text.split("\n")) {
    const bullet = BULLET.exec(line)
    const number = bullet ? null : NUMBERED.exec(line)
    const mark = bullet ?? number
    const before = blocks.at(-1)
    if (mark) {
      const item = line.slice(mark[0].length).trim()
      if (before?.kind === "list" && (before.start === null) === (number === null)) before.items.push(item)
      else blocks.push({ kind: "list", start: number ? Number(number[1]) : null, items: [item] })
    } else if (before?.kind === "list") before.items[before.items.length - 1] += `\n${line.trim()}`
    else if (before?.kind === "text") before.text += `\n${line}`
    else blocks.push({ kind: "text", text: line })
  }
  return blocks
}

/** A statement as headings, paragraphs, lists and input layouts. */
export const statementBlocks = (source: string): Block[] => {
  const blocks: Block[] = []
  let gap = 0
  let samples = false
  for (const part of source.replace(/\r/g, "").replace(/^\s*Problem (description|statement)\.?\s*/i, "").split(/\n[^\S\n]*(?=\n)/)) {
    const text = part.replace(/^\n+/, "").trimEnd()
    if (!text.trim()) {
      gap++
      continue
    }
    const previous = blocks.at(-1)
    const [first, ...rest] = text.split("\n")
    if (HEADING.test(first.trim())) {
      const title = first.trim().replace(/\s*:$/, "")
      // "Input" and "Output" inside the samples are still samples
      samples = SAMPLE.test(title) || (samples && /^(input|output)/i.test(title))
      blocks.push({ kind: "heading", text: title[0].toUpperCase() + title.slice(1) })
      const body = rest.join("\n")
      if (body.trim()) blocks.push(...(samples ? [{ kind: "raw" as const, text: body }] : splitLines(body)))
    } else if (samples) blocks.push({ kind: "raw", text })
    else if (/^\s*> /.test(text)) blocks.push({ kind: "format", text: text.replace(/^\s*> ?/gm, "") })
    else if (gap > 0 && previous?.kind === "text" && LEADS_TO_FORMAT.test(previous.text) && !BULLET.test(text) && !SENTENCE.test(text)) blocks.push({ kind: "format", text })
    else blocks.push(...splitLines(text))
    gap = 0
  }
  return blocks
}
