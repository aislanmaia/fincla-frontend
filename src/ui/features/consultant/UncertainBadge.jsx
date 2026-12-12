import React from "react";

import { T } from "../../tokens";
import { G } from "../../typography";

export const UNCERTAIN_LABEL = "Incerto";
export const UNCERTAIN_HINT = "Alguma dívida ficou fora da conta; o comprometimento pode ser maior";

/**
 * Selo neutro (tom de aviso, nunca o vermelho dos riscos confirmados) do cliente com `uncertain: true`.
 * O `main_situation` desse cliente é um código técnico (`debt_incomplete: ...`) e NUNCA vai para a tela:
 * quem chama passa só o fato de ser incerto.
 */
export function UncertainBadge({ maxWidth }) {
  return (
    <span
      data-testid="uncertain-badge"
      title={UNCERTAIN_HINT}
      style={{ ...G, fontSize: 11, color: T.amberInk, background: T.amberLight, border: `1px solid ${T.amberBorder}`, borderRadius: 99, padding: "2px 8px", fontWeight: 600, display: "inline-flex", alignItems: "center", maxWidth, whiteSpace: "nowrap" }}
    >
      {UNCERTAIN_LABEL}
    </span>
  );
}
