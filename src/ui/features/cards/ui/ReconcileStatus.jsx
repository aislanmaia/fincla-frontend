import React from "react";
import { ArrowLeftRight } from "lucide-react";

import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { monthName } from "../model/format.js";
import { invoiceActions } from "../model/invoiceStatus.js";

const TONE_COLOR = { green: T.greenDeep, mid: T.inkMid, amber: T.amberDeep };
const reset = { border: "none", background: "transparent", padding: 0, cursor: "pointer", textAlign: "left", font: "inherit" };

/**
 * Aviso "A fatura fechou" (FA.06a, FC.05a, TI.48a), selo "✓ Conferida…" (FA.06b, FC.05b, TI.48c) e alerta de diferença
 * (FA.06c, FC.05c, TI.48d), mais o link "Conferir com a fatura do banco ›" da fatura aberta (FA.05). Quem decide o quê é
 * `invoiceActions` (N20/N21/N65/N66). `invoice` é a fatura normalizada com `today` local (`toInvoice(raw, moeda, { today })`);
 * `canReconcile` já junta o papel e o plano (`canConferir`): sem ele não há botão, link nem aviso, e o selo vira texto.
 * Não desenha "Marcar como paga" nem a dica "fecha em N dias": são das telas.
 */
export function ReconcileStatus({ invoice, lastReconciliation = null, canReconcile = false, isMobile = false, archived = false, surface = "inside", today = null, onReconcile, onSeeDifference }) {
  const actions = invoiceActions({
    invoice, today, role: canReconcile ? "owner" : "member", hasBulkImport: true, archived, lastReconciliation, surface, isMobile,
  });
  const { notice, conferir, seal } = actions;
  if (!notice && !conferir && !seal) return null;
  // Selo e "Ver diferença": 28 visíveis; no celular o alvo chega a 44 com 8 de área de toque em cima e embaixo,
  // compensada por margem negativa para o layout não crescer (FC.05b: "mín. 28 visível, alvo 44").
  const touch = isMobile ? { padding: `${SPACE[8]}px 0`, margin: `-${SPACE[8]}px 0` } : { padding: 0, margin: 0 };
  const month = monthName(invoice.month);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8], alignItems: "stretch" }}>
      {notice ? (
        <div data-testid="reconcile-notice" style={{ ...TYPE.support, display: "flex", alignItems: "center", gap: SPACE[10], padding: `${SPACE[10]}px ${SPACE[12]}px`, borderRadius: RADIUS.chip, background: T.blueLight, color: T.blueDeep }}>
          <ArrowLeftRight size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span><span style={{ ...TYPE.chipValue }}>A fatura fechou.</span> Confira com a fatura do banco antes de pagar.</span>
        </div>
      ) : null}
      {conferir?.kind === "link" ? (
        <button type="button" onClick={onReconcile} style={{ ...reset, ...TYPE.link, color: T.blue, minHeight: isMobile ? TOUCH_TARGET : 40, padding: `0 ${SPACE[4]}px`, alignSelf: "flex-start" }}>{conferir.label}</button>
      ) : null}
      {conferir?.kind === "button" ? <Btn variant="secondary" size="lg" onClick={onReconcile}>{conferir.label}</Btn> : null}
      {seal ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: `${SPACE[2]}px ${SPACE[8]}px` }}>
          {seal.clickable ? (
            <button type="button" aria-label={`Conferir novamente a fatura de ${month}`} onClick={onReconcile} data-seal={seal.kind}
              style={{ ...reset, ...TYPE.chipValue, color: TONE_COLOR[seal.tone], minHeight: 28, boxSizing: "content-box", ...touch }}>
              {seal.text}
            </button>
          ) : (
            <span data-seal={seal.kind} style={{ ...TYPE.chipValue, color: TONE_COLOR[seal.tone] }}>{seal.text}</span>
          )}
          {seal.actionLabel ? (
            <button type="button" onClick={onSeeDifference} style={{ ...reset, ...TYPE.link, color: T.blue, minHeight: 28, boxSizing: "content-box", ...touch }}>{seal.actionLabel}</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
