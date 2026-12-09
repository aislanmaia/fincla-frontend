import React, { useEffect, useState, useSyncExternalStore } from "react";

import { RADIUS, SPACE, T } from "../ui/tokens";
import { G, TYPE } from "../ui/typography";
import { updateStore } from "./updateStore.js";

/** Acima da barra de baixo (40), abaixo de diálogos (50) e folhas/gavetas (60). */
const Z_UPDATE_BAR = 45;
/**
 * Altura da barra de baixo (BOTTOM_BAR_HEIGHT em BottomTabBar.jsx). Copiada para o chunk do PWA não puxar
 * o BottomTabBar inteiro; um teste garante que as duas continuam iguais.
 */
export const PWA_BOTTOM_BAR_HEIGHT = 76;
const WIDE_QUERY = "(min-width: 768px)";
const ENTER_CSS = `
@keyframes fincla-pwa-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.fincla-pwa-update { animation: fincla-pwa-rise 220ms ease-out both; }
@media (prefers-reduced-motion: reduce) { .fincla-pwa-update { animation: none; } }
`;

function useIsWide() {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return wide;
}

const BTN = { ...G, ...TYPE.buttonMobile, minHeight: 44, minWidth: 44, padding: `0 ${SPACE[16]}px`, borderRadius: RADIUS.chip, cursor: "pointer", boxSizing: "border-box" };

/**
 * Barra "Nova versão do Fincla disponível". `store` é injetável para teste; por padrão, o estado
 * alimentado pelo registro do service worker.
 */
export function UpdatePrompt({ store = updateStore }) {
  // Versão do worker em espera (0/false = nenhum). "Agora não" vale só para a versão dispensada.
  const waiting = useSyncExternalStore(store.subscribe, store.getSnapshot, () => 0);
  const [dismissedFor, setDismissedFor] = useState(null);
  const wide = useIsWide();
  if (!waiting || dismissedFor === waiting) return null;

  const position = wide
    ? { right: SPACE[16], bottom: SPACE[16], maxWidth: 380 }
    : { left: SPACE[12], right: SPACE[12], bottom: `calc(${PWA_BOTTOM_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px) + ${SPACE[8]}px)` };

  return (
    <>
      <style>{ENTER_CSS}</style>
      <div role="status" aria-live="polite" className="fincla-pwa-update" data-testid="update-prompt"
        style={{ position: "fixed", zIndex: Z_UPDATE_BAR, boxSizing: "border-box", display: "flex", alignItems: "center", flexWrap: "wrap", gap: SPACE[8], padding: SPACE[12], background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, boxShadow: "0 8px 24px rgba(0,0,0,0.14)", ...position }}>
        <span style={{ ...G, fontSize: 14, fontWeight: 600, color: T.ink, flex: "1 1 160px" }}>Nova versão do Fincla disponível</span>
        <button type="button" aria-label="Agora não" onClick={() => setDismissedFor(waiting)}
          style={{ ...BTN, border: "none", background: "transparent", color: T.inkMid }}>
          Agora não
        </button>
        <button type="button" onClick={() => store.apply()}
          style={{ ...BTN, border: "none", background: T.ink, color: T.surface }}>
          Atualizar
        </button>
      </div>
    </>
  );
}
