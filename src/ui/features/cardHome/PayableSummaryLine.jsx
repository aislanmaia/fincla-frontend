import React from "react";

import { SkelText } from "../../components/Skeleton.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { TYPE } from "../../typography";
import { PAYABLE_EMPTY, payableFailed } from "./PayableSummaryCard.jsx";

/**
 * Resumo "A pagar" do celular (TI.11): uma linha de 44, "A pagar até 07/12 · **R$ 3.119,19** · 3 faturas ›", que abre a folha TI.12.
 * Rótulo e contagem em `TYPE.support` `T.inkLight`; o valor em `TYPE.rowName` `T.ink`; o "›" em `T.inkFaint`. Sem fatura a pagar a linha é só a frase.
 */
const CHEVRON = { fontSize: 14, color: T.inkFaint }; // tokens-ok: seta "›" da linha do resumo (TI.11)

export function PayableSummaryLine({ state, payable, failedNames = [], onOpen }) {
  const shell = { display: "flex", alignItems: "center", gap: SPACE[6], width: "100%", minHeight: TOUCH_TARGET, boxSizing: "border-box", padding: `0 ${SPACE[12]}px`, background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, textAlign: "left" };
  if (state === "loading") return <div style={shell}><SkelText sample="A pagar até 07/12 · R$ 3.119,19 · 3 faturas" style={{ ...TYPE.support }} /></div>;
  // Falha ou nada a pagar: a frase da SPEC (ausência não é zero, nunca total) e a linha ainda abre a folha, onde os tiles mostram o vazio ou "—".
  if (state === "error" || !payable) {
    return (
      <button type="button" onClick={onOpen} aria-haspopup="dialog" style={{ ...shell, ...TYPE.support, color: T.inkLight, cursor: "pointer" }}>
        <span style={{ ...TYPE.support, color: state === "error" ? T.inkMid : T.inkLight, flex: 1, minWidth: 0 }}>{state === "error" ? payableFailed(failedNames) : PAYABLE_EMPTY}</span>
        <span aria-hidden="true" style={CHEVRON}>›</span>
      </button>
    );
  }
  const [head, count] = payable.label.split(" · ");
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" style={{ ...shell, ...TYPE.support, color: T.ink, cursor: "pointer" }}>
      <span style={{ ...TYPE.support, color: T.inkLight, flex: 1, minWidth: 0 }}>{head} · <b data-testid="payable-line-total" style={{ ...TYPE.rowName, color: T.ink }}>{payable.totalText}</b> · {count}</span>
      <span aria-hidden="true" style={CHEVRON}>›</span>
    </button>
  );
}
