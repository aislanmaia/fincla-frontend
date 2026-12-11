import React from "react";
import { T } from "../../../tokens";
import { G, NUM } from "../../../typography";
import { STEP_COUNT, stepCounterLabel } from "./flowModel.js";

/**
 * Cabeçalho: voltar (36×36; 44 no celular) · barra de 6px · contador "n/7" ("Pronto" no 7) · "Pular".
 * `step` = 1 a 7. Voltar some no 1; "Pular" some no 7.
 */
export function OnboardingHeader({ step, onBack, onSkip, isMobile = false, showBack, minimal = false }) {
  const size = isMobile ? 44 : 36;
  const pct = Math.round((Math.min(Math.max(step, 1), STEP_COUNT) / STEP_COUNT) * 100);
  const isLast = step >= STEP_COUNT;
  return (
    <header style={{ ...G, display: "flex", alignItems: "center", gap: 10, padding: "8px 12px" }}>
      <div style={{ width: size, height: size, flexShrink: 0 }}>
        {(showBack ?? step > 1) ? (
          <button
            type="button"
            aria-label="Voltar"
            onClick={onBack}
            style={{ width: size, height: size, borderRadius: size / 2, border: `1px solid ${T.border}`, background: T.surface, color: T.ink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
      </div>
      {minimal ? <div style={{ flex: 1 }} /> : null}
      {minimal ? null : <div
        role="progressbar"
        aria-label="Progresso do onboarding"
        aria-valuemin={1}
        aria-valuemax={STEP_COUNT}
        aria-valuenow={Math.min(Math.max(step, 1), STEP_COUNT)}
        aria-valuetext={isLast ? "Pronto" : `Passo ${step} de ${STEP_COUNT}`}
        style={{ flex: 1, height: 6, borderRadius: 3, background: T.border, overflow: "hidden" }}
      >
        <div style={{ width: `${pct}%`, height: "100%", background: T.blue, borderRadius: 3, transition: "width 300ms ease" }} />
      </div>}
      {minimal ? null : <span style={{ ...G, ...NUM, minWidth: 36, textAlign: "right", fontSize: 13, fontWeight: 600, color: T.inkMid }}>
        {stepCounterLabel(step)}
      </span>}
      <div style={{ minWidth: 52, display: "flex", justifyContent: "flex-end" }}>
        {!isLast && !minimal ? (
          <button
            type="button"
            onClick={onSkip}
            style={{ ...G, minHeight: isMobile ? 44 : 36, padding: "0 6px", border: "none", background: "transparent", color: T.inkLight, fontSize: 13, fontWeight: 500, cursor: "pointer" }}
          >
            Pular
          </button>
        ) : null}
      </div>
    </header>
  );
}
