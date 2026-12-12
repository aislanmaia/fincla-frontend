import React from "react";

import { Card } from "../../../components/primitives.jsx";
import { SegmentedBar } from "../../../components/SegmentedBar.jsx";
import { BAR_H, CARD_PAD, RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { useDebtPaidSplit } from "../model/hooks/useDebtPaidSplit.js";
import { paidSplitView } from "./paidSplitModel.js";

/**
 * Card "Dívidas no período" (E30): "Você pagou R$ X em dívidas: R$ Y de juros · R$ Z abateram a dívida", a barra de
 * duas partes com legenda (cor · nome · valor) e, se algo ficou sem divisão conhecida, a linha de aviso.
 * Some quando não houve pagamento em dívida no período (nunca "R$ 0"); em erro de leitura também some (o resto
 * da tela não depende dele). `subject` troca "Você" por outro sujeito (o cliente, na aba do consultor).
 */
export function DebtPaidSplitCard({ organizationId, start, end, enabled = true, subject = "Você", narrow = false }) {
  const resource = useDebtPaidSplit({ organizationId, start, end, enabled });
  const view = paidSplitView(resource.status === "ready" ? resource.data : null);
  if (!view.visible) return null;
  const sentence = `${subject} pagou ${view.paid} em dívidas: ${view.interest} de juros · ${view.principal} abateram a dívida`;
  return (
    <Card data-spec="debt-paid-split" style={{ padding: narrow ? CARD_PAD.mobile : CARD_PAD.desktop, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[12], minWidth: 0 }}>
      <span style={{ ...TYPE.kpiLabel, color: T.inkLight }}>Dívidas no período</span>
      <span data-testid="debt-paid-split-sentence" style={{ ...TYPE.cardTitle, color: T.ink, overflowWrap: "anywhere" }}>{sentence}</span>
      {view.unconverted && view.breakdown ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{view.breakdown}</span> : null}
      {view.parts.length > 0 ? <SegmentedBar parts={view.parts} height={BAR_H.category} isMobile={narrow} ariaLabel="Juros e abatimento no período" /> : null}
      {view.excludedLine ? <span data-testid="debt-paid-split-excluded" style={{ ...TYPE.rowMeta, color: T.inkLight }}>{view.excludedLine}</span> : null}
    </Card>
  );
}
