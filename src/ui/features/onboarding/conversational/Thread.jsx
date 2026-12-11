import React, { useCallback, useEffect, useRef } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion.js";

const SCROLL_MS = 440;
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

/**
 * Região rolável da conversa. Rola suave (~440ms, easeOutQuart) até o fim quando `scrollKey` muda
 * (ou até o topo do elemento devolvido por `target()`, se informado; o contêiner é `position: relative`); um gesto do usuário (roda, toque, teclas) interrompe.
 * Nunca usa `vh`; nunca centraliza no eixo do scroll (a coluna começa no topo e cresce para baixo).
 * `aria-live="polite"` anuncia balões novos.
 */
export function Thread({ children, scrollKey, target, "aria-label": ariaLabel = "Conversa com a Ana", style }) {
  const ref = useRef(null);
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
    if (to === from) return undefined;
    if (prefersReducedMotion() || typeof requestAnimationFrame !== "function" || typeof performance === "undefined") {
      el.scrollTop = to;
      return undefined;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / SCROLL_MS);
      el.scrollTop = from + (to - from) * easeOutQuart(t);
      raf.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    raf.current = requestAnimationFrame(step);
    return cancel;
  }, [scrollKey, cancel]);

  return (
    <div
      ref={ref}
      className="fincla-scroll"
      role="log"
      aria-live="polite"
      aria-label={ariaLabel}
      onWheel={cancel}
      onTouchStart={cancel}
      onPointerDown={cancel}
      onKeyDown={cancel}
      style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative", display: "flex", flexDirection: "column", gap: 12, padding: "12px 16px", ...style }}
    >
      {children}
    </div>
  );
}
