import type { DiffOp } from "@/engine/diff"

/** Word diff: removed words struck through in red, new words underlined in green, each labelled for screen readers. */
export function DiffView({ ops }: { ops: DiffOp[] }) {
  return (
    <div className="diff" data-testid="diff">
      {ops.map((o, i) =>
        o.type === "same" ? (
          <span key={i}>{o.text}</span>
        ) : o.type === "del" ? (
          <del key={i}>
            <span className="sr-only">[removed: </span>
            {o.text}
            <span className="sr-only">]</span>
          </del>
        ) : (
          <ins key={i}>
            <span className="sr-only">[added: </span>
            {o.text}
            <span className="sr-only">]</span>
          </ins>
        ),
      )}
    </div>
  )
}
