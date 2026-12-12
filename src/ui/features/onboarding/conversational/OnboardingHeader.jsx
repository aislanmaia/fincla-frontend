import React from "react";
import { T } from "../../../tokens";
import { G, NUM } from "../../../typography";
import { STEP_COUNT, stepCounterLabel } from "./flowModel.js";
import { ux } from "./uiScale.js";

/**
 * Cabeçalho: voltar (36×36; 44 no celular) · barra de 6px · contador "n/7" ("Pronto" no 7) · "Pular".
 * `step` = 1 a 7. Voltar some no 1; "Pular" some no 7.
 */
export function OnboardingHeader({ step, onBack, onSkip, isMobile = false, showBack, minimal = false }) {
  const size = isMobile ? 44 : ux(52);
  const pct = Math.round((Math.min(Math.max(step, 1), STEP_COUNT) / STEP_COUNT) * 100);
  const isLast = step >= STEP_COUNT;
  return (
    <header style={{ ...G, display: "flex", alignItems: "center", gap: isMobile ? 10 : ux(20), padding: isMobile ? "8px 12px" : `${ux(20)} ${ux(40)}` }}>
      <div style={{ width: size, height: size, flexShrink: 0 }}>
        {(showBack ?? step > 1) ? (
          <button
            type="button"
            aria-label="Voltar"
            onClick={onBack}
            style={{ width: size, height: size, borderRadius: "50%", border: `1px solid ${T.border}`, background: T.surface, color: T.ink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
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
        style={isMobile ? { flex: 1, height: 6, borderRadius: 3, background: T.border, overflow: "hidden" } : { width: ux(380), flex: "none", height: ux(8), borderRadius: 4, background: T.border, overflow: "hidden" }}
      >
        <div style={{ width: `${pct}%`, height: "100%", background: T.blue, borderRadius: 3, transition: "width 300ms ease" }} />
      </div>}
      {minimal ? null : <span style={{ ...G, ...NUM, minWidth: isMobile ? 36 : ux(40), textAlign: isMobile ? "right" : "left", fontSize: isMobile ? 13 : ux(15), fontWeight: 600, color: T.inkMid }}>
        {stepCounterLabel(step)}
      </span>}
      <div style={{ minWidth: isMobile ? 52 : 0, display: "flex", justifyContent: "flex-end" }}>
        {!isLast && !minimal ? (
          <button
            type="button"
            onClick={onSkip}
            style={{ ...G, minHeight: isMobile ? 44 : 40, padding: "0 6px", border: "none", background: "transparent", color: T.inkLight, fontSize: isMobile ? 13 : ux(15), fontWeight: 500, cursor: "pointer" }}
          >
            Pular
          </button>
        ) : null}
      </div>
    </header>
  );
}
