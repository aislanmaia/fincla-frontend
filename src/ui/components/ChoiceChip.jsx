import React from "react";

import { RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };

/**
 * Chip de escolha (CC.04, CC.05, CC.40, CC.60, CP.39). O visual tem `height` 32 ou 36; o ALVO de toque é sempre 44
 * (botão de 44 com margem negativa: a caixa que ocupa no layout continua a do visual). Pílula, pad 0 12, gap 6.
 *
 * `tone="default"`: `T.surface`, borda 1 `T.border`, `T.ink`. `selected` (CC.05): fundo e borda `T.ink`, texto `T.surface`,
 * `aria-pressed` (SÓ quando `selected` é passado: chip que abre painel não é alternância; repassa `aria-haspopup`/`aria-expanded`). O alvo tem 44 também na LARGURA. `tone="active"` (chips de período, CC.40): borda `T.blue`, fundo `T.blueLight`, texto `T.blueDeep`.
 */
export function ChoiceChip({ label, selected, onClick, height = 32, tone = "default", disabled = false, "aria-haspopup": ariaHasPopup, "aria-expanded": ariaExpanded }) {
  const side = (TOUCH_TARGET - height) / 2;
  const visual = selected
    ? { background: T.ink, borderColor: T.ink, color: T.surface }
    : tone === "active"
      ? { background: T.blueLight, borderColor: T.blue, color: T.blueDeep }
      : { background: T.surface, borderColor: T.border, color: T.ink };
  return (
    <button
      type="button"
      aria-pressed={selected === undefined ? undefined : selected}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={(e) => { if (!disabled) press(e.currentTarget.firstChild, true); }}
      onPointerUp={(e) => press(e.currentTarget.firstChild, false)}
      onPointerCancel={(e) => press(e.currentTarget.firstChild, false)}
      onPointerLeave={(e) => press(e.currentTarget.firstChild, false)}
      onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget.firstChild); }}
      onBlur={(e) => ringOff(e.currentTarget.firstChild)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: TOUCH_TARGET,
        height: TOUCH_TARGET,
        minWidth: TOUCH_TARGET,
        justifyContent: "center",
        margin: `${-side}px`,
        padding: `0 ${side}px`,
        outline: "none",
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
          minWidth: height,
          justifyContent: "center",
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
