import React from "react";

import { SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { cardOverdueWarnings } from "./listModel.js";

/**
 * B3: the overdue-invoice sentences under the Cartões line. Text only, in the warning tone: no action, so the same
 * block serves the Dívidas screen and the consultant's read-only tab. The "ver em Cartões" link stays on the line above.
 */
export function CardOverdueWarnings({ cards, padding }) {
  const warnings = cardOverdueWarnings(cards);
  if (!warnings) return null;
  return (
    <div data-testid="card-overdue-warnings" style={{ display: "flex", flexDirection: "column", gap: SPACE[4], padding, boxSizing: "border-box" }}>
      {warnings.lines.map((line) => (
        <span key={line.key} style={{ ...TYPE.rowMeta, color: T.amberDeep }}>{line.text}</span>
      ))}
      {warnings.moreText ? <span style={{ ...TYPE.rowMeta, color: T.amberDeep }}>{warnings.moreText}</span> : null}
    </div>
  );
}
