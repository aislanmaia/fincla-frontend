import React from "react";

import { MOTION, RADIUS, T, TOUCH_TARGET } from "../tokens";

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Medidas do interruptor (CC.36): trilho 44×26, pílula, bolinha 20 a 3 da borda.
const TRACK_W = 44; // tokens-ok: medida do interruptor da SPEC (CC.36)
const TRACK_H = 26; // tokens-ok: medida do interruptor da SPEC (CC.36)
const KNOB = 20; // tokens-ok: medida do interruptor da SPEC (CC.36)
const INSET = 3; // tokens-ok: medida do interruptor da SPEC (CC.36)

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL por estilo imperativo (convenção da SPEC §2).
const focusVisible = (el) => {
  try { return el.matches(":focus-visible"); } catch { return true; }
};
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };

/**
 * Interruptor (CC.36 "Uso pouco"): `role="switch"` com `aria-checked`. Desligado `T.borderHov`, ligado `T.amber`,
 * bolinha `T.surface`. A bolinha desliza por `transform` em 150 ms ease-out (§2.M); com "reduzir movimento" não há
 * transição. O botão tem 44 de altura (alvo de toque) e o trilho de 26 fica centralizado nele, sem mexer no layout.
 */
export function Switch({ checked, onChange, ariaLabel, disabled = false }) {
  const pull = (TOUCH_TARGET - TRACK_H) / 2;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled) onChange(!checked); }}
      onPointerDown={(e) => { if (!disabled) press(e.currentTarget.firstChild, true); }}
      onPointerUp={(e) => press(e.currentTarget.firstChild, false)}
      onPointerCancel={(e) => press(e.currentTarget.firstChild, false)}
      onPointerLeave={(e) => press(e.currentTarget.firstChild, false)}
      onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget.firstChild); }}
      onBlur={(e) => ringOff(e.currentTarget.firstChild)}
      style={{
        flex: "none",
        display: "inline-flex",
        alignItems: "center",
        width: TRACK_W,
        height: TOUCH_TARGET,
        minHeight: TOUCH_TARGET,
        margin: `${-pull}px 0`,
        padding: 0,
        outline: "none",
        border: "none",
        background: "transparent",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
      }}
    >
      <span
        aria-hidden="true"
        style={{ position: "relative", width: TRACK_W, height: TRACK_H, borderRadius: RADIUS.pill, background: checked ? T.amber : T.borderHov }}
      >
        <span
          data-testid="switch-knob"
          style={{
            position: "absolute",
            top: INSET,
            left: INSET,
            width: KNOB,
            height: KNOB,
            borderRadius: RADIUS.pill,
            background: T.surface,
            transform: `translateX(${checked ? TRACK_W - KNOB - 2 * INSET : 0}px)`,
            transition: reducedMotion() ? "none" : `transform ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}`,
          }}
        />
      </span>
    </button>
  );
}
