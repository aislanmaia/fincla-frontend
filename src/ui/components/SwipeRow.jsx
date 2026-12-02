import React from "react";

import { useSwipeActions } from "../features/transactions/useSwipeActions.js";
import { MOTION, T } from "../tokens";
import { TYPE } from "../typography";

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ACTION_W = 72; // tokens-ok: cada ação do deslizar tem 72 (EC.10)
const TONES = { default: { background: T.border, color: T.ink }, danger: { background: T.red, color: T.surface } };

/**
 * Linha que desliza à esquerda e revela ações (EC.10 "Editar" · "Excluir"): 72 de largura cada, na altura da linha.
 * Usa o hook `useSwipeActions` (só assume o gesto quando é claramente horizontal; a lista continua rolando).
 *
 * Teclado, sem gesto: as ações são botões de verdade, sempre na ordem do Tab logo depois do conteúdo da linha; o foco
 * dentro da linha revela as ações; sair do foco ou Esc as recolhe. Com "reduzir movimento" a linha aparece/volta sem deslize
 * (sem transição); sem ele, desliza em 200 ms ease-out.
 *
 * Várias linhas numa lista: passe o MESMO `swipe` (resultado de `useSwipeActions()` da lista) e um `rowId` por linha para
 * só uma ficar aberta; sozinha, cada linha cuida do próprio estado.
 */
export function SwipeRow({ actions, children, swipe = null, rowId = "row" }) {
  const own = useSwipeActions();
  const { handlers, isOpen, close } = swipe ?? own;
  const [focusWithin, setFocusWithin] = React.useState(false);
  const rootRef = React.useRef(null);
  const revealed = isOpen(rowId) || focusWithin;

  return (
    <div
      ref={rootRef}
      data-testid="swipe-row"
      data-open={revealed ? "true" : "false"}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => { if (!rootRef.current?.contains(event.relatedTarget)) setFocusWithin(false); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !revealed) return;
        setFocusWithin(false);
        close();
      }}
      style={{ position: "relative", overflow: "hidden" }}
    >
      <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, display: "flex" }}>
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            onClick={() => { close(); setFocusWithin(false); action.onRun(); }}
            style={{ ...TYPE.chipValue, width: ACTION_W, border: "none", cursor: "pointer", ...(TONES[action.tone] ?? TONES.default) }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <div
        {...handlers(rowId)}
        data-testid="swipe-row-content"
        style={{
          position: "relative",
          background: T.surface,
          touchAction: "pan-y",
          transform: `translateX(${revealed ? -ACTION_W * actions.length : 0}px)`,
          transition: reducedMotion() ? "none" : `transform ${MOTION.duration.d200}ms ${MOTION.ease.easeOut}`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
