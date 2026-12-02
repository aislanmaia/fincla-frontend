import React from "react";
import { X } from "lucide-react";

import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };

/**
 * Chip de filtro neutro do Extrato (EX.22, EC.07): `T.surface`, borda 1 `T.borderHov`, `T.ink`, pílula, 32 de altura,
 * quadradinho 8×8 na cor da categoria e "✕" que remove (`aria-label` "Remover filtro {label}").
 *
 * Computador: pad 0 6 0 10, ✕ 18×18. Celular (`isMobile`): pad 0 6 0 12, ✕ 20×20 dentro de um alvo de 44 (margem
 * negativa: o chip continua com 32 no layout). `swatchColor`: sem a prop não há quadradinho (ex.: "Semana"); `null` usa
 * `T.categoryNeutral` (categoria sem cor).
 */
export function FilterChip({ label, swatchColor, onRemove, isMobile = false }) {
  const withSwatch = swatchColor !== undefined;
  const box = isMobile ? 20 : 18; // tokens-ok: ✕ 20×20 no celular, 18×18 no computador (EC.07, EX.22)
  const target = isMobile ? TOUCH_TARGET : box;
  const pull = (target - box) / 2;
  return (
    <span
      style={{
        ...TYPE.chipLabel,
        display: "inline-flex",
        alignItems: "center",
        gap: SPACE[6],
        height: 32, // tokens-ok: chip de filtro visível de 32 (EX.22, EC.07)
        boxSizing: "border-box",
        padding: isMobile ? `0 ${SPACE[6]}px 0 ${SPACE[12]}px` : `0 ${SPACE[6]}px 0 ${SPACE[10]}px`,
        background: T.surface,
        border: `1px solid ${T.borderHov}`,
        borderRadius: RADIUS.pill,
        color: T.ink,
        maxWidth: "100%",
      }}
    >
      {withSwatch ? (
        <span aria-hidden="true" style={{ flex: "none", width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: swatchColor ?? T.categoryNeutral }} />
      ) : null}
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      <button
        type="button"
        aria-label={`Remover filtro ${label}`}
        onClick={onRemove}
        onPointerDown={(e) => press(e.currentTarget.firstChild, true)}
        onPointerUp={(e) => press(e.currentTarget.firstChild, false)}
        onPointerCancel={(e) => press(e.currentTarget.firstChild, false)}
        onPointerLeave={(e) => press(e.currentTarget.firstChild, false)}
        onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget.firstChild); }}
        onBlur={(e) => ringOff(e.currentTarget.firstChild)}
        style={{
          flex: "none",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: target,
          height: target,
          minHeight: target,
          margin: `${-pull}px`,
          outline: "none",
          padding: 0,
          border: "none",
          background: "transparent",
          cursor: "pointer",
        }}
      >
        <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: box, height: box, borderRadius: RADIUS.pill, color: T.inkGhost }}>
          <X size={11} strokeWidth={2.5} />
        </span>
      </button>
    </span>
  );
}
