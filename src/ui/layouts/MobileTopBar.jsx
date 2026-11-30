import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";

import { T } from "../tokens";
import { G } from "../typography";
import { SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "./safeArea.js";

/** Só o que o aparelho informa (0 no navegador, o entalhe no app instalado); ver `safeArea.js`. */
export const TOP_SAFE_AREA = SAFE_TOP;
// A barra sangra até as bordas; os botões das pontas recuam do entalhe quando o aparelho está deitado.
const SAFE_LEFT_PAD = `calc(4px + ${SAFE_LEFT})`;
const SAFE_RIGHT_PAD = `calc(4px + ${SAFE_RIGHT})`;
export const TOP_BAR_ROW = 44;
/** Rolagem a partir da qual o título grande da tela "virou" a barra compacta. */
export const COMPACT_AFTER_PX = 40;

const textButton = { ...G, height: TOP_BAR_ROW, minWidth: 44, padding: "0 12px", border: 0, background: "transparent", cursor: "pointer", fontSize: 17, fontWeight: 500, color: T.ink };

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function MenuButton({ actions }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  // Aberto: o foco entra na primeira ação; Esc e o toque fora fecham; ao fechar o foco volta ao "⋯".
  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    const close = () => { setOpen(false); buttonRef.current?.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    const onOutside = (e) => { if (!menuRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside, { passive: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
    };
  }, [open]);
  return (
    <div style={{ position: "relative", justifySelf: "end" }}>
      <button ref={buttonRef} type="button" aria-label="Mais ações" aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        style={{ width: 44, height: 44, border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? (
        <div ref={menuRef} role="menu" style={{ position: "absolute", right: 4, top: 44, minWidth: 200, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.14)", padding: 4 }}>
          {actions.map((a) => (
            <button key={a.key} type="button" role="menuitem" onClick={(e) => { e.stopPropagation(); setOpen(false); buttonRef.current?.focus({ preventScroll: true }); a.onRun(); }}
              style={{ ...G, display: "block", width: "100%", minHeight: 44, padding: "0 12px", border: 0, background: "transparent", textAlign: "left", cursor: "pointer", fontSize: 15, color: a.danger ? T.red : T.ink }}>
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Topo do celular (final-topo-celular): a barra de 44 px colada no topo da tela (abaixo só da área segura que o aparelho informar, 0 no navegador).
 * - tela principal: a barra só aparece ao rolar (o título grande de 34 px é o da própria tela), com o título
 *   de 17 px centralizado, fundo translúcido e linha fina; tocar nela volta ao topo;
 * - tela de dentro: barra desde o início, "‹ <tela de cima>" (44×44), título no centro e "⋯" com as ações;
 * - seleção: "Cancelar · N selecionados · Concluir".
 * Nunca tem "+" nem avatar (estão na barra de baixo).
 */
export function MobileTopBar({ config, scrollEl, menuActions = null, selection = null }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    setScrolled((scrollEl?.scrollTop ?? 0) > COMPACT_AFTER_PX);
    if (!scrollEl) return undefined;
    const onScroll = () => setScrolled(scrollEl.scrollTop > COMPACT_AFTER_PX);
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollEl.removeEventListener("scroll", onScroll);
  }, [scrollEl, config.title]);

  const compact = Boolean(selection) || config.kind === "inner" || scrolled;
  const scrollToTop = () => scrollEl?.scrollTo?.({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  const hasMenu = menuActions?.length > 0;

  let row;
  if (selection) {
    row = (
      <>
        <button type="button" onClick={stop(selection.onCancel)} style={{ ...textButton, justifySelf: "start" }}>Cancelar</button>
        <b style={{ ...G, fontSize: 17, fontWeight: 600, color: T.ink }}>{selection.count === 1 ? "1 selecionado" : `${selection.count} selecionados`}</b>
        <button type="button" onClick={stop(selection.onDone)} style={{ ...textButton, justifySelf: "end", fontWeight: 600 }}>Concluir</button>
      </>
    );
  } else if (config.kind === "inner" && config.back) {
    row = (
      <>
        <button type="button" onClick={stop(() => config.back?.run?.())}
          style={{ ...G, display: "inline-flex", alignItems: "center", gap: 6, justifySelf: "start", minWidth: 44, height: TOP_BAR_ROW, padding: "0 8px", border: 0, background: "transparent", cursor: "pointer", fontSize: 17, fontWeight: 500, color: T.ink }}>
          <ChevronLeft size={22} aria-hidden="true" />
          {config.back.label}
        </button>
        <b style={{ ...G, fontSize: 17, fontWeight: 600, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.ink }}>{config.title}</b>
        {hasMenu ? <MenuButton actions={menuActions} /> : <span />}
      </>
    );
  } else {
    row = (
      <>
        <span />
        <b style={{ ...G, fontSize: 17, fontWeight: 600, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.ink }}>{config.title}</b>
        {hasMenu ? <MenuButton actions={menuActions} /> : <span />}
      </>
    );
  }

  return (
    <div data-testid="mobile-top-bar" data-compact={compact ? "true" : "false"} aria-hidden={compact ? undefined : "true"}
      style={{
        position: "absolute", top: 0, left: 0, right: 0, zIndex: 30,
        background: "rgba(248,247,245,0.86)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
        borderBottom: `1px solid ${T.border}`,
        opacity: compact ? 1 : 0, visibility: compact ? "visible" : "hidden", pointerEvents: compact ? "auto" : "none",
        transition: compact ? "opacity var(--mo-fast, 120ms) var(--mo-fast-ease, ease-out)" : "opacity var(--mo-fast, 120ms) var(--mo-fast-ease, ease-out), visibility 0s linear var(--mo-fast, 120ms)",
      }}>
      <div data-testid="mobile-top-bar-safe" style={{ height: TOP_SAFE_AREA }} />
      <div data-testid="mobile-top-bar-row" onClick={scrollToTop}
        style={{ height: TOP_BAR_ROW, display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", padding: `0 ${SAFE_RIGHT_PAD} 0 ${SAFE_LEFT_PAD}`, cursor: "default" }}>
        {row}
      </div>
    </div>
  );
}
