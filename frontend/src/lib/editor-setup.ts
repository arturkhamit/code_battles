import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete"
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from "@codemirror/commands"
import { cpp } from "@codemirror/lang-cpp"
import { python } from "@codemirror/lang-python"
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language"
import { EditorState, type Extension } from "@codemirror/state"
import { EditorView, highlightActiveLine, keymap, lineNumbers, placeholder } from "@codemirror/view"
import { tags as t } from "@lezer/highlight"
import type { Language } from "../types/battle"

// the colours are the site's tokens (globals.css); layout and font come from the box around the editor
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.processingInstruction], color: "var(--color-accent)" },
  { tag: [t.string, t.special(t.string), t.character], color: "var(--color-code-string)" },
  { tag: [t.number, t.bool, t.null, t.self, t.escape], color: "var(--color-bronze)" },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName), t.meta], color: "var(--color-yellow)" },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.name)], color: "var(--color-code-type)" },
  { tag: t.comment, color: "var(--color-sub)" },
])

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "var(--color-text)" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.5rem", overscrollBehavior: "contain" },
    ".cm-content": { padding: "0.75rem 0", caretColor: "var(--color-text)" },
    ".cm-line": { padding: "0 0.75rem 0 0.5rem" },
    ".cm-gutters": { backgroundColor: "var(--color-bg)", color: "var(--color-sub)", border: "none", paddingLeft: "0.25rem" },
    ".cm-activeLine": { backgroundColor: "transparent" },
    "&.cm-focused .cm-activeLine": { backgroundColor: "rgb(255 255 255 / 0.04)" },
    ".cm-placeholder": { color: "var(--color-sub)" },
    "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--color-surface-4)" },
    "&.cm-focused .cm-nonmatchingBracket": { backgroundColor: "rgb(239 83 80 / 0.3)" },
  },
  { dark: true },
)

/** Tab: the selected lines move right; with no selection, spaces up to the next stop */
const tab = (view: EditorView) => {
  if (!view.state.selection.main.empty) return indentMore(view)
  const { from } = view.state.selection.main
  const column = from - view.state.doc.lineAt(from).from
  view.dispatch(view.state.replaceSelection(" ".repeat(4 - (column % 4))), { scrollIntoView: true, userEvent: "input" })
  return true
}

/** Highlighting, indentation and brackets. No autocompletion on purpose: hints would change the contest. */
export const editorSetup = (onSubmit: () => void): Extension => [
  keymap.of([
    { key: "Mod-Enter", run: () => (onSubmit(), true) },
    { key: "Tab", run: tab, shift: indentLess },
    // Esc, then Tab leaves the editor (no keyboard trap)
    { key: "Escape", run: (view) => (view.setTabFocusMode(10_000), false) },
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...historyKeymap,
  ]),
  lineNumbers(),
  history(),
  indentUnit.of("    "),
  EditorState.tabSize.of(4),
  indentOnInput(),
  bracketMatching(),
  closeBrackets(),
  highlightActiveLine(),
  // a phone fits about 30 characters: a line that scrolls sideways hides its own start
  window.matchMedia?.("(max-width: 639px)").matches ? EditorView.lineWrapping : [],
  syntaxHighlighting(colours),
  theme,
  EditorView.contentAttributes.of({ "aria-label": "Code editor" }),
]

export const languageSetup = (language: Language): Extension =>
  language === "python" ? [python(), placeholder("# read input(), print the answer")] : [cpp(), placeholder("// read stdin, print the answer")]

export const editableSetup = (canEdit: boolean): Extension => [EditorView.editable.of(canEdit), EditorState.readOnly.of(!canEdit)]
