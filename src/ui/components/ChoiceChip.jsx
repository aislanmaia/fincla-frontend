import React from "react";

import { RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

/**
 * Chip de escolha (CC.04, CC.05, CC.40, CC.60, CP.39). O visual tem `height` 32 ou 36; o ALVO de toque é sempre 44
 * (botão de 44 com margem negativa: a caixa que ocupa no layout continua a do visual). Pílula, pad 0 12, gap 6.
 *
 * `tone="default"`: `T.surface`, borda 1 `T.border`, `T.ink`. `selected` (CC.05): fundo e borda `T.ink`, texto `T.surface`,
 * `aria-pressed`. `tone="active"` (chips de período, CC.40): borda `T.blue`, fundo `T.blueLight`, texto `T.blueDeep`.
 */
export function ChoiceChip({ label, selected = false, onClick, height = 32, tone = "default", disabled = false }) {
  const visual = selected
    ? { background: T.ink, borderColor: T.ink, color: T.surface }
    : tone === "active"
      ? { background: T.blueLight, borderColor: T.blue, color: T.blueDeep }
      : { background: T.surface, borderColor: T.border, color: T.ink };
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: TOUCH_TARGET,
        height: TOUCH_TARGET,
        margin: `${-(TOUCH_TARGET - height) / 2}px 0`,
        padding: 0,
        border: "none",
        background: "transparent",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
        maxWidth: "100%",
      }}
    >
      <span
        style={{
          ...TYPE.chipLabel,
          display: "inline-flex",
          alignItems: "center",
          gap: SPACE[6],
          height,
          boxSizing: "border-box",
          padding: `0 ${SPACE[12]}px`,
          border: "1px solid",
          borderRadius: RADIUS.pill,
          whiteSpace: "nowrap",
          ...visual,
        }}
      >
        {label}
      </span>
    </button>
  );
}
