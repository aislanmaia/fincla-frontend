import React from "react";

import { BAR_H, RADIUS, SPACE, T } from "../../tokens";
import { TYPE } from "../../typography";

/**
 * Barra do ciclo (TI.49, TI.50): trilho `T.grayLight`, cheio na cor do cartão (`BAR_H.category` 8), e os rótulos embaixo. `bar` é o
 * resultado de `cycleBar(...)` (N17): `{ percent, labels }`; fatura paga traz só `{ paidLine }` e vira a frase; sem métrica
 * (`percent` nulo) não há barra. Sem animação (§2.M).
 */
export function CycleBar({ bar, color }) {
  if (!bar) return null;
  if (bar.paidLine) return <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{bar.paidLine}</span>;
  if (bar.percent == null || !bar.labels) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
      <div role="progressbar" aria-label="Ciclo da fatura" aria-valuemin={0} aria-valuemax={100} aria-valuenow={bar.percent} style={{ height: BAR_H.category, borderRadius: RADIUS.pill, background: T.grayLight, overflow: "hidden" }}>
        <div style={{ width: `${bar.percent}%`, height: "100%", background: color ?? T.categoryNeutral }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: SPACE[8], ...TYPE.rowMeta, color: T.inkLight }}>
        {bar.labels.map((label) => <span key={label}>{label}</span>)}
      </div>
    </div>
  );
}
