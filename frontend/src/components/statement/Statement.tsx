import { statementSections, type Block } from "../../lib/statement-blocks"
import { MathText } from "./MathText"
import { SectionCard } from "./SectionCard"

const BlockView = ({ block }: { block: Block }) => {
  switch (block.kind) {
    case "list": {
      const items = block.items.map((item, i) => (
        <li key={i} className="pl-1 break-words whitespace-pre-wrap"><MathText>{item}</MathText></li>
      ))
      const list = "flex flex-col gap-2 pl-5 marker:text-sub"
      return block.start === null ? <ul className={`list-disc ${list}`}>{items}</ul> : <ol start={block.start} className={`list-decimal ${list}`}>{items}</ol>
    }
    case "format":
      return <div className="overflow-x-auto rounded-md border border-card-border bg-bg p-3 font-mono text-sm leading-6 whitespace-pre text-text"><MathText>{block.text}</MathText></div>
    case "raw":
      return <pre className="overflow-x-auto rounded-md border border-card-border bg-bg p-3 font-mono text-sm leading-6 text-text">{block.text}</pre>
    case "text":
      return <p className="break-words whitespace-pre-wrap"><MathText>{block.text}</MathText></p>
  }
}

/** The statement as plates, one per section. */
export const Statement = ({ text }: { text: string }) =>
  statementSections(text).map((section, i) => (
    <SectionCard key={i} title={section.title} index={i}>
      <div className="flex max-w-[75ch] flex-col gap-4 text-read text-text/90">
        {section.blocks.map((block, k) => <BlockView key={k} block={block} />)}
      </div>
    </SectionCard>
  ))
