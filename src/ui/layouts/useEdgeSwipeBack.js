import { useEffect, useRef } from "react";

const EDGE_PX = 24;
const MIN_DX = 60;
const MAX_DY = 40;

/** O gesto de dentro de uma folha ou de uma faixa que rola para o lado é desse elemento, não do "voltar". */
function startsInsideOwnGesture(target) {
  if (!target?.closest) return false;
  if (target.closest('[role="dialog"]')) return true;
  for (let el = target; el && el !== document.body; el = el.parentElement) {
    const overflowX = window.getComputedStyle(el).overflowX;
    if ((overflowX === "auto" || overflowX === "scroll") && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

/**
 * "Deslizar da borda também volta" (tela de dentro, celular): o toque começa na borda esquerda e vai para a
 * direita, mais na horizontal que na vertical. `enabled = false` desliga (telas principais).
 */
export function useEdgeSwipeBack(onBack, enabled) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!enabled) return undefined;
    let start = null;
    let last = null;
    const onStart = (e) => {
      const t = e.touches?.[0];
      start = t && t.clientX <= EDGE_PX && !startsInsideOwnGesture(e.target) ? { x: t.clientX, y: t.clientY } : null;
      last = start;
    };
    const onMove = (e) => {
      const t = e.touches?.[0];
      if (start && t) last = { x: t.clientX, y: t.clientY };
    };
    // O sistema tomou o gesto (chamada, rolagem nativa): só descarta, nunca navega.
    const onCancel = () => { start = null; last = null; };
    const onEnd = () => {
      if (start && last) {
        const dx = last.x - start.x;
        const dy = Math.abs(last.y - start.y);
        if (dx >= MIN_DX && dy <= MAX_DY && dx > dy) latest.current?.();
      }
      start = null;
      last = null;
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onCancel);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
    };
  }, [enabled]);
}
