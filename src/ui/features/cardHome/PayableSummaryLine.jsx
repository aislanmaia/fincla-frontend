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

export function PayableSummaryLine({ state, payable, failedNames = [], onOpen, onRetry }) {
  const shell = { display: "flex", alignItems: "center", gap: SPACE[6], width: "100%", minHeight: TOUCH_TARGET, boxSizing: "border-box", padding: `0 ${SPACE[12]}px`, background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, textAlign: "left" };
  if (state === "loading") return <div style={shell}><SkelText sample="A pagar até 07/12 · R$ 3.119,19 · 3 faturas" style={{ ...TYPE.support }} /></div>;
  // Falha: nunca "Nenhuma fatura a pagar" (ausência não é zero) nem total; a frase da SPEC e "Tentar de novo".
  if (state === "error") {
    return (
      <div role="alert" style={{ ...shell, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", paddingTop: SPACE[8], paddingBottom: SPACE[8] }}>
        <span style={{ ...TYPE.support, color: T.inkMid, flex: 1, minWidth: 0 }}>{payableFailed(failedNames)}</span>
        {onRetry ? <button type="button" onClick={onRetry} style={{ ...TYPE.link, minHeight: TOUCH_TARGET, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>Tentar de novo</button> : null}
      </div>
    );
  }
  if (!payable) return <div style={shell}><span style={{ ...TYPE.support, color: T.inkLight }}>{PAYABLE_EMPTY}</span></div>;
  const [head, count] = payable.label.split(" · ");
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" style={{ ...shell, ...TYPE.support, color: T.ink, cursor: "pointer" }}>
      <span style={{ ...TYPE.support, color: T.inkLight, flex: 1, minWidth: 0 }}>{head} · <b style={{ ...TYPE.rowName, color: T.ink }}>{payable.totalText}</b> · {count}</span>
      <span aria-hidden="true" style={CHEVRON}>›</span>
    </button>
  );
}
