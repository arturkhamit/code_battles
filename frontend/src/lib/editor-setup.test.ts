import { insertNewlineAndIndent } from "@codemirror/commands"
import { EditorState } from "@codemirror/state"
import { expect, it } from "vitest"
import type { Language } from "../types/battle"
import { editorSetup, languageSetup } from "./editor-setup"

/** Enter at "|" */
const enter = (language: Language, text: string) => {
  const at = text.indexOf("|")
  let state = EditorState.create({
    doc: text.replace("|", ""),
    selection: { anchor: at },
    extensions: [editorSetup(() => {}), languageSetup(language)],
  })
  insertNewlineAndIndent({ state, dispatch: (tr) => (state = tr.state) })
  const { head } = state.selection.main
  return `${state.sliceDoc(0, head)}|${state.sliceDoc(head)}`
}

it("Enter keeps the indent, and goes one level deeper after a colon or a brace", () => {
  expect(enter("python", "for i in a:|")).toBe("for i in a:\n    |")
  expect(enter("python", "for i in a:\n    x = 1|")).toBe("for i in a:\n    x = 1\n    |")
  expect(enter("cpp", "int main() {|}")).toBe("int main() {\n    |\n}")
})
