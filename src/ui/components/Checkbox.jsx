import React from "react";
import { Check } from "lucide-react";

import { RADIUS, SPACE, T, TOUCH_TARGET } from "../tokens";
import { TYPE } from "../typography";

/**
 * Caixa de seleção (CP.60 "Uso pouco", EC.19 caixa da seleção do Extrato). Um `<input type="checkbox">` de verdade
 * (teclado, foco e leitor de tela de graça), escondido sobre a caixa desenhada; o `<label>` em volta é o alvo e tem
 * no mínimo 44 de altura (margem negativa: o layout fica com a altura da caixa).
 *
 * `size={16}` (CP.60): marcada `T.ink` com ✓ `T.surface`; rótulo `TYPE.note` `T.inkLight`. `size={22}` (EC.19):
 * marcada `T.blue` com ✓ `T.surface`. Desmarcada: borda 1.5 `T.inkFaint`. `RADIUS.sm`.
 * Sem `label`, passe `ariaLabel` (o nome acessível não pode faltar).
 */
export function Checkbox({ checked, onChange, label = null, ariaLabel, disabled = false, size = 16 }) {
  const fill = size === 22 ? T.blue : T.ink; // tokens-ok: 22 = caixa do celular (EC.19)
  const pull = (TOUCH_TARGET - size) / 2;
  return (
    <label
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: SPACE[6],
        minHeight: TOUCH_TARGET,
        margin: `${-pull}px 0`,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label ? undefined : ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "inherit" }}
      />
      <span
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
