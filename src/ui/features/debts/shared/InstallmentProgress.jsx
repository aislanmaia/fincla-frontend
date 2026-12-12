import React from "react";

import { InstallmentTicks } from "../../../components/InstallmentTicks.jsx";
import { BAR_H, RADIUS, SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { ABSENT } from "../model/debtFormat.js";

/** Acima disso os quadradinhos não cabem (A2): computador 24, celular 12. */
export const TICKS_MAX = Object.freeze({ desktop: 24, mobile: 12 });

/**
 * Progresso das parcelas (A2): até 24 parcelas (celular: até 12) são os quadradinhos de `InstallmentTicks`; acima, uma
 * barra `BAR_H.invoice` com as pagas em `T.green` sobre trilho `T.grayLight` e o texto “{pagas}/{total} · faltam {n}”.
 * `remaining` (do BE) vence a conta `total − pagas`. Pagas desconhecidas (`null`) nunca viram zero: “—/{total}” e
 * barra sem preenchimento (R-G1). `showCaption={false}` esconde o texto (quem chama escreve a própria linha, D9).
 */
export function InstallmentProgress({ paid, total, isMobile = false, showNumbers = true, current = null, paidNumbers = null, remaining = null, showCaption = true }) {
  const n = Number(total);
  if (!Number.isInteger(n) || n <= 0) return null;
  const limit = isMobile ? TICKS_MAX.mobile : TICKS_MAX.desktop;
  if (n <= limit) {
    return (
      <div data-installment-progress data-mode="ticks">
        <InstallmentTicks total={n} paid={Number.isFinite(paid) ? paid : null} paidNumbers={paidNumbers} current={current} showNumbers={showNumbers} />
      </div>
    );
  }
  const known = Number.isFinite(paid);
  const done = known ? Math.min(Math.max(paid, 0), n) : null;
  const left = Number.isFinite(remaining) ? remaining : known ? n - done : null;
  const caption = known ? `${done}/${n} · faltam ${left}` : `${ABSENT}/${n}`;
  const label = known ? `${done} de ${n} parcelas pagas, faltam ${left}` : `${n} parcelas`;
  const pct = known ? `${Number(((done / n) * 100).toFixed(2))}%` : null;
  return (
    <div data-installment-progress data-mode="bar" style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
      <div role="img" aria-label={label} data-bar-track style={{ position: "relative", height: BAR_H.invoice, borderRadius: RADIUS.pill, background: T.grayLight, overflow: "hidden" }}>
        {pct ? <span data-bar-fill aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: pct, background: T.green, borderRadius: RADIUS.pill }} /> : null}
      </div>
      {showCaption ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{caption}</span> : null}
    </div>
  );
}
