import type { CSSProperties } from "react"
import { statementBlocks, type Block } from "../../lib/statement-blocks"
import { MathText } from "./MathText"

const BlockView = ({ block }: { block: Block }) => {
  switch (block.kind) {
    case "heading":
      return <h3 className="mt-2 font-semibold text-text">{block.text}</h3>
    case "list": {
      const items = block.items.map((item, i) => (
        <li key={i} className="pl-1 break-words whitespace-pre-wrap"><MathText>{item}</MathText></li>
      ))
      const list = "flex flex-col gap-1.5 pl-5 marker:text-sub"
      return block.start === null ? <ul className={`list-disc ${list}`}>{items}</ul> : <ol start={block.start} className={`list-decimal ${list}`}>{items}</ol>
    }
    case "format":
      return <div className="overflow-x-auto rounded-lg bg-bg p-3 font-mono text-sm leading-6 whitespace-pre text-text"><MathText>{block.text}</MathText></div>
    case "raw":
      return <pre className="overflow-x-auto rounded-lg bg-bg p-3 font-mono text-sm leading-6 text-text">{block.text}</pre>
    case "text":
      return <p className="break-words whitespace-pre-wrap"><MathText>{block.text}</MathText></p>
  }
}

export const Statement = ({ text }: { text: string }) => (
  <div className="flex flex-col gap-3 text-read text-text/90">
    {statementBlocks(text).map((block, i) => (
      <div key={i} style={{ "--i": Math.min(i, 8) } as CSSProperties} className="block-in min-w-0">
        <BlockView block={block} />
      </div>
    ))}
  </div>
)
