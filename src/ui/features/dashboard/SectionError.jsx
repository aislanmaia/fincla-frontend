import React from "react";
import { T } from "../../tokens";
import { G } from "../../typography";

/** Falha de UMA seção: fica no lugar do miolo, com a mesma altura mínima do esqueleto (sem pulo). */
export function SectionError({ text, onRetry, minHeight }) {
  return (
    <div
      role="status"
      data-testid="section-error"
      style={{ ...G, minHeight, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", gap: 8, fontSize: 13, color: T.inkMid }}
    >
      <span>{text}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          style={{ ...G, minHeight: 44, padding: "0 14px", border: `1px solid ${T.border}`, borderRadius: 9, background: "none", color: T.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          Tentar de novo
        </button>
      ) : null}
    </div>
  );
}
