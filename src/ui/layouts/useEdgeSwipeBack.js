import { useEffect, useRef } from "react";

const EDGE_PX = 24;
const MIN_DX = 60;
const MAX_DY = 40;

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
      start = t && t.clientX <= EDGE_PX ? { x: t.clientX, y: t.clientY } : null;
      last = start;
    };
    const onMove = (e) => {
      const t = e.touches?.[0];
      if (start && t) last = { x: t.clientX, y: t.clientY };
    };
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
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);
}
