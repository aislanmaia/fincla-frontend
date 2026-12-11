import React, { useCallback, useEffect, useRef } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion.js";

const SCROLL_MS = 440;
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
const PAGE_MS = 700;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Região rolável da conversa. `pages` (celular): cada passo é uma "página" de altura cheia com respiro entre elas, e a troca de passo desliza (~700ms). Rola suave (~440ms, easeOutQuart) até o fim quando `scrollKey` muda
 * (ou até o topo do elemento devolvido por `target()`, se informado; o contêiner é `position: relative`); um gesto do usuário (roda, toque, teclas) interrompe.
 * Nunca usa `vh`; nunca centraliza no eixo do scroll (a coluna começa no topo e cresce para baixo).
 * `aria-live="polite"` anuncia balões novos.
 */
export function Thread({ children, scrollKey, target, pages = false, className = "", "aria-label": ariaLabel = "Conversa com a Ana", style }) {
  const ref = useRef(null);
  const mounted = useRef(false);
  const raf = useRef(null);

  const cancel = useCallback(() => {
    if (raf.current != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf.current);
    raf.current = null;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const max = Math.max(0, el.scrollHeight - el.clientHeight);
    const targetEl = typeof target === "function" ? target() : null;
    const to = targetEl ? Math.min(max, Math.max(0, targetEl.offsetTop - 8)) : max;
    const from = el.scrollTop;
    cancel();
    const first = !mounted.current;
    mounted.current = true;
    if (to === from) return undefined;
    if (first && pages) {
      el.scrollTop = to;
      return undefined;
    }
    if (prefersReducedMotion() || typeof requestAnimationFrame !== "function" || typeof performance === "undefined") {
      el.scrollTop = to;
      return undefined;
    }
    const start = performance.now();
    const dur = pages && targetEl ? PAGE_MS : SCROLL_MS;
    const ease = pages && targetEl ? easeInOutCubic : easeOutQuart;
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      el.scrollTop = from + (to - from) * ease(t);
      raf.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    raf.current = requestAnimationFrame(step);
    return cancel;
  }, [scrollKey, cancel]);

  return (
    <div
      ref={ref}
      className={`fincla-scroll ${className}`.trim()}
      role="log"
      aria-live="polite"
      aria-label={ariaLabel}
      onWheel={cancel}
      onTouchStart={cancel}
      onPointerDown={cancel}
      onKeyDown={cancel}
      style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative", display: "flex", flexDirection: "column", gap: pages ? 56 : 12, padding: "12px 16px", ...style }}
    >
      {children}
    </div>
  );
}
