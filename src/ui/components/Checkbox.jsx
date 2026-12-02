import React from "react";
import { Check } from "lucide-react";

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
 * Caixa de seleção (CP.60 "Uso pouco", EC.19 caixa da seleção do Extrato). Um `<input type="checkbox">` de verdade
 * (teclado, foco e leitor de tela de graça), escondido sobre a caixa desenhada; o `<label>` em volta é o alvo e tem
 * no mínimo 44 de altura (margem negativa: o layout fica com a altura da caixa).
 *
 * `size={16}` (CP.60): marcada `T.ink` com ✓ `T.surface`; rótulo `TYPE.note` `T.inkLight`. `size={22}` (EC.19):
 * marcada `T.blue` com ✓ `T.surface`. Desmarcada: borda 1.5 `T.inkFaint`. `RADIUS.sm`.
 * `disabled` ("ocupado") usa `aria-disabled`: o foco não cai e a mudança é ignorada. Sem `label` o alvo também tem 44 de largura.
 * Sem `label`, passe `ariaLabel` (o nome acessível não pode faltar).
 */
export function Checkbox({ checked, onChange, label = null, ariaLabel, disabled = false, size = 16 }) {
  const fill = size === 22 ? T.blue : T.ink; // tokens-ok: 22 = caixa do celular (EC.19)
  const pull = (TOUCH_TARGET - size) / 2;
  const boxRef = React.useRef(null);
  return (
    <label
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: SPACE[6],
        minHeight: TOUCH_TARGET,
        ...(label ? { margin: `${-pull}px 0` } : { minWidth: TOUCH_TARGET, justifyContent: "center", margin: `${-pull}px` }),
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        aria-disabled={disabled || undefined}
        aria-label={label ? undefined : ariaLabel}
        onChange={(event) => { if (!disabled) onChange(event.target.checked); }}
        onPointerDown={() => { if (!disabled) press(boxRef.current, true); }}
        onPointerUp={() => press(boxRef.current, false)}
        onPointerCancel={() => press(boxRef.current, false)}
        onPointerLeave={() => press(boxRef.current, false)}
        onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(boxRef.current); }}
        onBlur={() => ringOff(boxRef.current)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "inherit" }}
      />
      <span
        ref={boxRef}
        aria-hidden="true"
        style={{
          flex: "none",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: size,
          height: size,
          boxSizing: "border-box",
          borderRadius: RADIUS.sm,
          border: `1.5px solid ${checked ? fill : T.inkFaint}`,
          background: checked ? fill : "transparent",
          color: T.surface,
        }}
      >
        {checked ? <Check size={size === 22 ? 14 : 12} strokeWidth={3} /> : null}
      </span>
      {label ? <span style={{ ...TYPE.note, color: T.inkLight }}>{label}</span> : null}
    </label>
  );
}
