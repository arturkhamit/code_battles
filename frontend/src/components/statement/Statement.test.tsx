import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { statementSections } from "../../lib/statement-blocks"
import { MathText } from "./MathText"
import { Statement } from "./Statement"

/** the markup without classes: <sub>, <sup>, <var>, text */
const html = (text: string, links = true) => renderToStaticMarkup(<MathText links={links}>{text}</MathText>).replace(/ (class|title|style)="[^"]*"/g, "")

describe("formulas", () => {
  it.each([
    ["a_1, a_2", "<var>a</var><sub>1</sub>, <var>a</var><sub>2</sub>"],
    ["2 ⋅ 10^{5}", "2 ⋅ 10<sup>5</sup>"],
    ["10^9+7", "10<sup>9</sup>+7"],
    ["modulo 10 ^ 9 + 7", "modulo 10<sup>9</sup> + 7"],
    ["w_{c_k}", "<var>w</var><sub><var>c</var><sub><var>k</var></sub></sub>"],
    ["2 \\leq N", "2 ≤ <var>N</var>"],
    ["$ 1 \\ leq N \\ leq 10 ^ 5 $", "<span>1 ≤ <var>N</var> ≤ 10<sup>5</sup></span>"],
    ["\\\\{A_i\\\\}", "{<var>A</var><sub><var>i</var></sub>}"],
    ["1≤ n≤ 2⋅ 10^5, x=\u0338 y", "1 ≤ <var>n</var> ≤ 2 ⋅ 10<sup>5</sup>, <var>x</var> <span>≠</span> <var>y</var>"],
    ["1 \\pmod{2}", "1 (mod 2)"],
    ["the i^th line", "the <var>i</var><sup><var>th</var></sup> line"],
  ])("%s", (source, expected) => expect(html(source)).toBe(expected))

  it.each([
    "<sender_name>: ILLEGAL_ERASE_ARGUMENT by Kita_masa",
    "print x^y^z or (x^y)^z",
    "the dough is $ A and the price of the toppings is $ B",
    "a player, i. e. me",
  ])("leaves plain text alone: %s", (source) => {
    const out = html(source)
    expect(out).not.toMatch(/<(sub|sup)>/)
    expect(renderToStaticMarkup(<MathText>{source}</MathText>).replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">")).toBe(source)
  })

  it("draws fractions, code and tables", () => {
    expect(html("\\frac{n^{2}}{10}")).toContain("<sup>2</sup>")
    expect(html("print `Yes`")).toBe("print <code>Yes</code>")
    expect(html("\\begin{array}{cc} a & b \\\\\\ \\hline 1 & 2 \\end{array}").match(/<td>/g)).toHaveLength(4)
  })

  it("survives broken markup", () => {
    for (const s of ["a_{", "10^", "\\frac", "$$$", "_", "\\", "{}_{}", "`", "\\begin{array}"]) expect(() => html(s)).not.toThrow()
  })
})

it("links only to http(s), never inside a button, and never as HTML", () => {
  expect(html("[walls](https://example.com/a)")).toBe('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">walls</a>')
  expect(html("[walls](https://example.com/a)", false)).toBe("walls")
  expect(html("[x](javascript:alert(1))")).not.toContain("<a")
  expect(html("<img src=x onerror=alert(1)>")).not.toContain("<img")
})

describe("sections", () => {
  const outline = (text: string) => statementSections(text).map((s) => [s.title, s.blocks.map((b) => b.kind)])

  it("gives every part its own plate", () => {
    const text = "Solve it.\n\nConstraints\n\n* 1 \\leq N\n* N is even\n\nInput\n\nInput is given in the following format:\n\n\nN M\nA_1 B_1\n\n\nOutput\nPrint it."
    expect(outline(text)).toEqual([["Statement", ["text"]], ["Constraints", ["list"]], ["Input", ["text", "format"]], ["Output", ["text"]]])
    const out = renderToStaticMarkup(<Statement text={text} />)
    expect(out.match(/<section/g)).toHaveLength(4)
    expect(out.match(/<li/g)).toHaveLength(2)
  })

  it("finds headings glued to the text around them", () => {
    expect(outline("Story.\nInput:\nN\nOutput:- \nM\nNote:\n\nNo holes.")).toEqual([["Statement", ["text"]], ["Input", ["text"]], ["Output", ["text"]], ["Note", ["text"]]])
    expect(outline("Story.\nOutput : A single number.")).toEqual([["Statement", ["text"]], ["Output", ["text"]]])
  })

  it("keeps samples as they are and a text without headings whole", () => {
    expect(outline("S.\n\nExample\n\nInput\n\na_1 * b\n\nOutput\n\n3")).toEqual([["Statement", ["text"]], ["Input", ["raw"]], ["Output", ["raw"]]])
    expect(outline("One.\n\nTwo input lines.")).toEqual([["Statement", ["text", "text"]]])
    expect(outline("Problem Statement\n\nGo.")).toEqual([["Statement", ["text"]]])
  })
})
