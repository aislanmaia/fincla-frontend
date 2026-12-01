import React from "react";
import { T } from "../../tokens";
import { G } from "../../typography";

/**
 * Shortcut pills under a budget limit field ("Sua média: R$ 900"). Each suggestion is
 * `{ key, label, amount }`; clicking one calls `onPick(amount)`. Nothing to suggest renders nothing.
 */
export function BudgetSuggestionPills({ suggestions, onPick, isMobile = false }) {
  if (!suggestions || suggestions.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {suggestions.map((sg) => (
        <button
          key={sg.key}
          type="button"
          onClick={() => onPick(sg.amount)}
          style={{ ...G, height: isMobile ? 40 : 36, padding: "0 12px", border: `1px solid ${T.border}`, borderRadius: 999, background: T.surface, fontSize: 13, fontWeight: 500, color: T.ink, cursor: "pointer" }}
        >
          {sg.label}
        </button>
      ))}
    </div>
  );
}
