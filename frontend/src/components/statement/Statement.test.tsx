import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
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

it("splits a statement into headings, lists and the input layout", () => {
  const out = renderToStaticMarkup(
    <Statement text={"Solve it.\n\nConstraints\n\n* 1 \\leq N\n* N is even\n\nInput\n\nInput is given in the following format:\n\n\nN M\nA_1 B_1\n\n\nOutput\nPrint it."} />,
  )
  expect(out.match(/<h3/g)).toHaveLength(3)
  expect(out.match(/<li/g)).toHaveLength(2)
  expect(out).toMatch(/font-mono[^>]*>.*N.*M/)
})
