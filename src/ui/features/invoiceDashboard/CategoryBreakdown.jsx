import { useState } from "react";

import { BAR_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { categoryList } from "../cards/model/invoiceMetrics.js";
import { fmtCents } from "../cards/model/format.js";

/**
 * FA.26–FA.29: "Gasto por categoria": barra empilhada na cor de cada categoria e uma linha por categoria
 * (■ nome · % · valor), na ordem da N24. Cada linha abre o Extrato filtrado pela categoria (`onOpen({ id, name })`).
 * Total desconhecido aparece "—". Sem categorias o bloco some (§5: "Gasto por categoria … somem").
 */
export function CategoryBreakdown({ breakdown, currency, onOpen, compact = false }) {
  const all = categoryList(breakdown);
  const [expanded, setExpanded] = useState(false);
  if (all.length === 0) return null;
  // Celular (FC.14e): 3 linhas e "Ver as {N} categorias", que mostra as demais na mesma folha e some.
  const folded = compact && !expanded && all.length > 3;
  const list = folded ? all.slice(0, 3) : all;
  return (
    <section data-testid="category-breakdown" aria-label="Gasto por categoria" style={{ display: "flex", flexDirection: "column", gap: SPACE[10], minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[8], flexWrap: "wrap" }}>
        <h2 style={compact ? { ...TYPE.kpiLabelMobile, color: T.inkLight, margin: 0 } : { ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Gasto por categoria</h2>
        <span style={{ ...TYPE.note, color: T.inkLight }}>clique para ver os lançamentos</span>
      </div>
      <div aria-hidden="true" style={{ display: "flex", gap: SPACE[2], height: BAR_H.split, borderRadius: RADIUS.pill, overflow: "hidden" }}>
        {all.filter((c) => c.percentage != null).map((c) => <div key={`${c.id}:${c.name}`} style={{ flexGrow: Number(c.percentage), flexBasis: 0, background: c.color ?? T.categoryNeutral }} />)}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {list.map((c) => (
          <button key={`${c.id}:${c.name}`} type="button" data-testid="category-row" onClick={() => onOpen?.({ id: c.id, name: c.name })}
            style={{ display: "flex", alignItems: "center", gap: SPACE[10], minHeight: compact ? TOUCH_TARGET : 36, padding: 0, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer", textAlign: "left" }}>
            <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: c.color ?? T.categoryNeutral, flexShrink: 0 }} />
            <span style={{ ...TYPE.support, color: T.ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
            <span style={{ ...TYPE.note, color: T.inkLight }}>{c.percent == null ? "—" : `${c.percent}%`}</span>
            <span style={{ ...TYPE.chipValue, color: T.ink, minWidth: 90, textAlign: "right" }}>{fmtCents(c.totalCents, currency)}</span>
          </button>
        ))}
      </div>
      {folded ? <button type="button" onClick={() => setExpanded(true)} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, minHeight: TOUCH_TARGET, textAlign: "left", cursor: "pointer", alignSelf: "flex-start" }}>{`Ver as ${all.length} categorias`}</button> : null}
      <span style={{ ...TYPE.note, color: T.inkLight }}>Cada linha abre a aba Extrato já filtrada pela categoria</span>
    </section>
  );
}
