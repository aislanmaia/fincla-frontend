import React from "react";

import { T } from "../../tokens";
import { G } from "../../typography";

export const LATE_DEBT_LABEL = "Parcela atrasada";

/**
 * Selo (tom de perigo) do cliente com `late_debt_installments > 0`. O `main_situation` de quem só está na
 * lista por isso é um código técnico (`debt_late: ...`) e NUNCA vai para a tela: a frase vem de `lateDebtSentence`.
 */
export function LateDebtBadge({ maxWidth, title }) {
  return (
    <span
      data-testid="late-debt-badge"
      title={title}
      style={{ ...G, fontSize: 11, color: T.red, background: T.redLight, border: `1px solid ${T.red}`, borderRadius: 99, padding: "2px 8px", fontWeight: 700, display: "inline-flex", alignItems: "center", maxWidth, whiteSpace: "nowrap" }}
    >
      {LATE_DEBT_LABEL}
    </span>
  );
}
