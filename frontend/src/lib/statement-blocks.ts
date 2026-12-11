export type Block =
  | { kind: "text"; text: string }
  | { kind: "list"; start: number | null; items: string[] }
  /** an input layout: lines kept as they are, formulas inside still drawn */
  | { kind: "format"; text: string }
  /** samples left in the text: shown as they are */
  | { kind: "raw"; text: string }

export type Section = { title: string; blocks: Block[] }

// The API sends a statement as one string (TaskInfo.description); its sections are lines of their own with these names.
const NAMES = String.raw`problem(?: statement| description)?|story|(?:input|output)(?: format)?|examples?|notes?|hints?|constraints?|explanation|interaction|scoring|subtasks?|samples?(?: (?:input|output))?(?: \d+)?`
const HEADING = new RegExp(`^(?:${NAMES})$`, "i")
// a name on its own line, however it is punctuated ("Input:", "Output:-"), also right under other text
const HEADING_LINE = new RegExp(String.raw`^[^\S\n]*(${NAMES})[^\S\n]*(?::-?)?[^\S\n]*$`, "gim")
// "Output : A single number", the text on the heading's own line
const HEADING_INLINE = /^[^\S\n]*((?:input|output)(?: format)?|constraints|explanation)[^\S\n]*:-?[^\S\n]*(?=\S)/gim
const SAMPLE = /^(examples?|samples?)\b/i
const LEADS_TO_FORMAT = /\b(formats?|follows|following|form)\b[^\n]{0,20}[:.]\s*$/i
// four words in a row is a sentence, not an input layout
const SENTENCE = /[a-z]{2,} [a-z]{2,} [a-z]{2,} [a-z]{2,}/i
const BULLET = /^\s*[*•]\s+(?![*\s])/
const NUMBERED = /^\s*(\d+)\.\s+(?=[A-Za-z"“(])/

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

const sectionTitle = (heading: string) => {
  const name = heading.toLowerCase()
  return /^(problem|story)/.test(name) ? "Statement" : name[0].toUpperCase() + name.slice(1)
}

/** A statement as titled sections of paragraphs, lists and input layouts. What comes before the first heading is "Statement". */
export const statementSections = (source: string): Section[] => {
  const text = source
    .replace(/\r/g, "")
    .replace(/^\s*Problem (description|statement)\.?\s*/i, "")
    .replace(HEADING_INLINE, "\n\n$1\n\n")
    .replace(HEADING_LINE, "\n\n$1\n\n")
  const sections: Section[] = [{ title: "Statement", blocks: [] }]
  let gap = 0
  let samples = false
  for (const raw of text.split(/\n[^\S\n]*(?=\n)/)) {
    const part = raw.replace(/^\n+/, "").trimEnd()
    if (!part.trim()) {
      gap++
      continue
    }
    const heading = part.trim()
    const { title, blocks } = sections[sections.length - 1]
    if (HEADING.test(heading)) {
      // "Input" and "Output" inside the samples are still samples
      samples = SAMPLE.test(heading) || (samples && /^(input|output)/i.test(heading))
      const next = sectionTitle(heading)
      if (next !== title) sections.push({ title: next, blocks: [] })
      // the blank line after a heading is ours or the source's: it says nothing about the text below
      gap = 0
      continue
    }
    const previous = blocks.at(-1)
    if (samples) blocks.push({ kind: "raw", text: part })
    else if (/^\s*> /.test(part)) blocks.push({ kind: "format", text: part.replace(/^\s*> ?/gm, "") })
    else if (gap > 0 && previous?.kind === "text" && LEADS_TO_FORMAT.test(previous.text) && !BULLET.test(part) && !SENTENCE.test(part)) blocks.push({ kind: "format", text: part })
    else blocks.push(...splitLines(part))
    gap = 0
  }
  return sections.filter((section) => section.blocks.length > 0)
}
