import { useEffect, useRef, useState } from "react"
import { Compartment } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import { editableSetup, editorSetup, languageSetup } from "../lib/editor-setup"
import type { Language } from "../types/battle"

export type CodeEditorProps = {
  /** read once: from then on the editor owns the text and reports every change */
  initialCode: string
  language: Language
  canEdit: boolean
  onChange: (code: string) => void
  onSubmit: () => void
}

/** CodeMirror 6, loaded on its own (CodePanel), so the landing does not carry it. Fills its box. */
const CodeEditor = ({ initialCode, language, canEdit, onChange, onSubmit }: CodeEditorProps) => {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const [slots] = useState(() => ({ language: new Compartment(), editable: new Compartment() }))
  // what the editor is created with, and the handlers it calls: always the latest
  const latest = useRef({ code: initialCode, language, canEdit, onChange, onSubmit })
  useEffect(() => {
    Object.assign(latest.current, { language, canEdit, onChange, onSubmit })
  })

  useEffect(() => {
    if (!hostRef.current) return
    const now = latest.current
    const view = new EditorView({
      parent: hostRef.current,
      doc: now.code,
      extensions: [
        editorSetup(() => now.onSubmit()),
        slots.language.of(languageSetup(now.language)),
        slots.editable.of(editableSetup(now.canEdit)),
        EditorView.updateListener.of((u) => {
          if (!u.docChanged) return
          now.code = u.state.doc.toString()
          now.onChange(now.code)
        }),
      ],
    })
    viewRef.current = view
    return () => {
      viewRef.current = null
      view.destroy()
    }
  }, [slots])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: slots.language.reconfigure(languageSetup(language)) })
  }, [slots, language])
  useEffect(() => {
    viewRef.current?.dispatch({ effects: slots.editable.reconfigure(editableSetup(canEdit)) })
  }, [slots, canEdit])

  return <div ref={hostRef} className="absolute inset-0" />
}

export default CodeEditor
