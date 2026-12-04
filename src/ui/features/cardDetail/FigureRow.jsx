import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";

/** Linha "rótulo ······ valor" da folha do limite. */
export function FigureRow({ row, strong = false }) {
  const amber = row.tone === "amber";
  return (
    <div data-figure={row.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[12], minHeight: 32, borderTop: `1px solid ${T.grayLight}` }}>{/* tokens-ok: linha de 32 da tabela do limite (Owner 04/12) */}
      <span style={{ ...TYPE.support, color: amber ? T.amberInk : T.inkMid }}>{row.label}</span>
      <span style={{ ...(strong ? TYPE.rowName : TYPE.support), color: amber ? T.amberInk : T.ink, fontWeight: 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{row.value}</span>
    </div>
  );
}
