import React from "react";

import { BAR_H, RADIUS, SPACE, T } from "../tokens";

/**
 * Barra de passos dos cadastros (A2): um traço por passo, `BAR_H.thin` de altura, `SPACE[4]` entre eles; passos feitos
 * (até o atual) em `T.ink`, por fazer em `T.border`. `aria-label` padrão “Passo {n} de {total}”.
 */
export function StepProgress({ total, current, ariaLabel }) {
  const n = Number(total);
  if (!Number.isInteger(n) || n <= 0) return null;
  const now = Math.min(Math.max(Number(current) || 0, 0), n);
  return (
    <div
      role="progressbar"
      aria-label={ariaLabel ?? `Passo ${now} de ${n}`}
      aria-valuemin={1}
      aria-valuemax={n}
      aria-valuenow={now}
      style={{ display: "flex", gap: SPACE[4], width: "100%" }}
    >
      {Array.from({ length: n }, (_, i) => {
        const done = i + 1 <= now;
        return (
          <span
            key={i}
            data-step={i + 1}
            data-state={done ? "done" : "todo"}
            aria-hidden="true"
            style={{ flex: 1, height: BAR_H.thin, borderRadius: RADIUS.pill, background: done ? T.ink : T.border }}
          />
        );
      })}
    </div>
  );
}
