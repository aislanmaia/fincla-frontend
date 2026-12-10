import React, { useRef } from "react";

import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };

/**
 * Segmentado de abas e de ordem (MC.11, CP.01–CP.03, CP.49, CP.64): trilho `T.grayLight` com pad 4, opção escolhida
 * `T.surface` + `T.ink` + sombra `T.sm`, as outras `T.inkLight` sem fundo.
 *
 * `role="group"` (opções com `aria-pressed`) ou `role="tablist"` (opções `role="tab"` com `aria-selected`). Nos dois,
 * só a opção escolhida está na ordem do Tab (as outras, no ←/→); ←/→ andam entre as opções (com volta), Home/End vão às
 * pontas, e a escolha acompanha o foco. `value` fora das opções = nenhuma escolhida (a 1ª continua alcançável pelo Tab).
 * `columns` (só mobile) troca as colunas iguais por um `grid-template-columns` (MC.11: "0.8fr 0.8fr 1.2fr").
 *
 * `size="desktop"`: opção 32, pad 0 12, `RADIUS.option`, trilho `RADIUS.control`, `inline-flex`. `size="mobile"`: trilho
 * de 44 de altura (opção 36 + pad 4) em toda a largura, opções iguais, `RADIUS.controlSm`, trilho `RADIUS.chip`.
 */
export function SegmentedControl({ options, value, onChange, size = "desktop", role = "group", ariaLabel, columns = null, wrap = false }) {
  const refs = useRef([]);
  const mobile = size === "mobile";
  const tabs = role === "tablist";
  const selectedIndex = options.findIndex((o) => o.value === value);

  const move = (to) => {
    const index = (to + options.length) % options.length;
    refs.current[index]?.focus();
    if (options[index].value !== value) onChange(options[index].value);
  };
  const onKeyDown = (event, index) => {
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: options.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    move(keys[event.key]);
  };

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      style={{
        display: mobile || wrap ? "grid" : "inline-flex",
        ...(mobile
          ? { gridAutoFlow: "column", ...(columns ? { gridTemplateColumns: columns } : { gridAutoColumns: "1fr" }), width: "100%", minHeight: TOUCH_TARGET, boxSizing: "border-box", alignItems: "stretch" }
          : wrap
          ? { gridAutoFlow: "column", gridAutoColumns: "1fr", width: "100%", boxSizing: "border-box", alignItems: "stretch" }
          : null),
        gap: SPACE[2],
        padding: SPACE[4],
        background: T.grayLight,
        borderRadius: mobile ? RADIUS.chip : RADIUS.control,
      }}
    >
      {options.map((option, index) => {
        const selected = index === selectedIndex;
        return (
          <button
            key={option.value}
            ref={(el) => { refs.current[index] = el; }}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? selected : undefined}
            aria-pressed={tabs ? undefined : selected}
            tabIndex={selected || (selectedIndex < 0 && index === 0) ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onPointerDown={(e) => press(e.currentTarget, true)}
            onPointerUp={(e) => press(e.currentTarget, false)}
            onPointerCancel={(e) => press(e.currentTarget, false)}
            onPointerLeave={(e) => press(e.currentTarget, false)}
            onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget); }}
            onBlur={(e) => ringOff(e.currentTarget)}
            style={{
              ...TYPE.chipLabel,
              height: wrap && !mobile ? "auto" : mobile ? TOUCH_TARGET - 2 * SPACE[4] : 32, // tokens-ok: opção de 32 no computador (CP.02, CP.64)
              ...(wrap && !mobile ? { minHeight: CONTROL_H.xs } : null),
              padding: wrap && !mobile ? `${SPACE[6]}px ${SPACE[8]}px` : mobile ? `0 ${SPACE[4]}px` : `0 ${SPACE[12]}px`,
              border: "none",
              borderRadius: mobile ? RADIUS.controlSm : RADIUS.option,
              background: selected ? T.surface : "transparent",
              color: selected ? T.ink : T.inkLight,
              boxShadow: selected ? T.sm : "none",
              cursor: "pointer",
              whiteSpace: wrap && !mobile ? "normal" : "nowrap",
              ...(wrap && !mobile ? { textAlign: "center" } : null),
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
