import React from "react";

import { RADIUS, SPACE, T } from "../tokens";
import { TYPE } from "../typography";

const TICK_H = 22; // tokens-ok: altura da faixa de parcelas (JN.07)

const STATE_STYLE = {
  paid: { background: T.greenLight, color: T.greenDeep, ...TYPE.chartAxis },
  current: { background: T.ink, color: T.surface, ...TYPE.chartAxisActive },
  future: { background: T.grayLight, color: T.inkMid, ...TYPE.chartAxis },
};

/**
 * Faixa de parcelas (JN.07, JN.22): quadrados 1…`total`, gap 4, altura 22, `RADIUS.sm`. Pagas `greenLight`/`greenDeep`,
 * a atual `T.ink`/`T.surface` 10/700, as próximas `grayLight`/`inkMid`. `paid` (contagem) ou `paidNumbers` (lista, com buracos; vence `paid`); nulos (não sabemos) não marcam nenhuma como
 * paga; a atual vence a paga se os números se cruzarem. `showNumbers={false}` desenha os quadrados sem número.
 */
export function InstallmentTicks({ total, paid = null, paidNumbers = null, current = null, showNumbers = true }) {
  const n = Number(total);
  if (!Number.isInteger(n) || n <= 0) return null;
  // `paidNumbers` (lista do BE, pode ter buracos) vence `paid` (contagem: as N primeiras).
  const set = Array.isArray(paidNumbers) ? new Set(paidNumbers.filter((v) => Number.isInteger(v) && v >= 1 && v <= n)) : null;
  const paidCount = set ? set.size : Number.isFinite(paid) ? paid : null;
  const isPaid = (number) => (set ? set.has(number) : Number.isFinite(paid) && number <= paid);
  const paidText = paidCount === null ? "" : `, ${paidCount} ${paidCount === 1 ? "paga" : "pagas"}`;
  const label = `${current ? `Parcela ${current} de ${n}` : `${n} parcelas`}${paidText}`;
  return (
    <div role="img" aria-label={label} data-ticks style={{ display: "grid", gridTemplateColumns: `repeat(${n}, 1fr)`, gap: SPACE[4] }}>
      {Array.from({ length: n }, (_, i) => {
        const number = i + 1;
        const state = number === current ? "current" : isPaid(number) ? "paid" : "future";
        return (
          <span
            key={number}
            data-tick={number}
            data-state={state}
            aria-hidden="true"
            style={{ ...STATE_STYLE[state], display: "flex", alignItems: "center", justifyContent: "center", height: TICK_H, borderRadius: RADIUS.sm }}
          >
            {showNumbers ? number : ""}
          </span>
        );
      })}
    </div>
  );
}
