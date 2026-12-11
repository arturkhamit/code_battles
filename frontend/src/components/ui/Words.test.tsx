import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import { Words } from "./Words"

it("keeps the text, joins split strings into whole words and leaves elements alone", () => {
  const n = 12
  const { container } = render(
    <p>
      <Words>
        Rank #{n}, up <b>two places</b> today
      </Words>
    </p>,
  )
  expect(container.textContent).toBe("Rank #12, up two places today")
  expect([...container.querySelectorAll(".word")].map((w) => w.textContent)).toEqual(["Rank", "#12,", "up", "today"])
})
