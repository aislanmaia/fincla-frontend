import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";

import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../tokens";
import { G, TYPE } from "../typography";
import { AnchoredMenu } from "../components/AnchoredMenu.jsx";
import { CardContextMenu } from "../features/cards/ui/CardContextMenu.jsx";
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

function MenuButton({ actions, width = 220 }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuId = useId();
  const close = useCallback(() => setOpen(false), []);
  // Menu em portal (AnchoredMenu): acima da lista, com a camada que engole o toque fora, foco que entra e volta ao "⋯",
  // e fechamento só por gesto de rolagem do usuário. Antes era um popover absoluto: o toque fora vazava para a linha de baixo.
  return (
    <div style={{ position: "relative", justifySelf: "end" }}>
      <button ref={buttonRef} type="button" aria-label="Mais ações" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        style={{ width: 44, height: 44, border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? (
        <AnchoredMenu anchorRef={buttonRef} id={menuId} onClose={close} width={width} style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[6], display: "flex", flexDirection: "column", gap: SPACE[2] }}>
          {actions.map((a) => (
            <React.Fragment key={a.key}>
              {a.divider ? <div role="separator" style={{ borderTop: `1px solid ${T.grayLight}`, margin: `${SPACE[4]}px ${SPACE[8]}px` }} /> : null}
              {a.sectionLabel ? <div style={{ ...TYPE.kpiLabelMobile, color: T.inkGhost, padding: `${SPACE[4]}px ${SPACE[12]}px ${SPACE[2]}px` }}>{a.sectionLabel}</div> : null}
              <button type="button" role="menuitem" disabled={a.disabled ? true : undefined} aria-disabled={a.disabled ? true : undefined}
                onClick={(e) => { e.stopPropagation(); if (a.disabled) return; setOpen(false); a.onRun(); }}
                style={{
                  ...TYPE.rowTextSheet,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: SPACE[8],
                  flexShrink: 0,
                  width: "100%",
                  boxSizing: "border-box",
                  minHeight: TOUCH_TARGET,
                  padding: a.disabled && a.reason ? `${SPACE[8]}px ${SPACE[12]}px` : `0 ${SPACE[12]}px`,
                  border: 0,
                  borderRadius: RADIUS.option,
                  background: a.checked ? T.blueLight : "transparent",
                  textAlign: "left",
                  cursor: a.disabled ? "default" : "pointer",
                  fontWeight: a.checked ? TYPE.rowName.fontWeight : TYPE.rowTextSheet.fontWeight,
                  color: a.disabled ? T.inkGhost : a.danger ? T.red : a.checked ? T.blueDeep : T.ink,
                }}>
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span>{a.label}</span>
                  {a.disabled && a.reason ? <span style={{ ...TYPE.rowMeta, display: "block", marginTop: SPACE[2], color: T.inkGhost }}>{a.reason}</span> : null}
                </span>
                {a.checked ? <Check size={16} strokeWidth={2.4} color={T.blue} aria-hidden="true" style={{ flex: "none" }} /> : null}
              </button>
            </React.Fragment>
          ))}
        </AnchoredMenu>
      ) : null}
    </div>
  );
}

/**
 * "⋯" que abre o MESMO menu FC.15 das telas de cartão (`CardContextMenu`: caixa 300, véu, seções, item 44 + borda). A tela entrega o
 * `spec` `{ sections, card, menuLabel, tabLabel, onSelect(id), onOpenSettings }` por `useMobileMenuSpec`.
 */
function SpecMenuButton({ spec }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  return (
    <div style={{ position: "relative", justifySelf: "end" }}>
      <button ref={buttonRef} type="button" aria-label={spec.menuLabel} aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        style={{ width: 44, height: 44, border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? <CardContextMenu sections={spec.sections} tabLabel={spec.tabLabel} anchorRef={buttonRef} isMobile card={spec.card} onSelect={(item) => spec.onSelect(item.id)} onOpenSettings={spec.onOpenSettings} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/**
 * Topo do celular (final-topo-celular): a barra de 44 px colada no topo da tela (abaixo só da área segura que o aparelho informar, 0 no navegador).
 * - tela principal: a barra só aparece ao rolar (o título grande de 34 px é o da própria tela), com o título
 *   de 17 px centralizado, fundo translúcido e linha fina; tocar nela volta ao topo;
 * - tela de dentro: barra desde o início, "‹ <tela de cima>" (44×44), título no centro e "⋯" com as ações; com `largeTitle`
 *   (D-M1 de Dívidas) o título só aparece na barra depois de rolar (antes, é o título grande da própria tela); voltar sem
 *   rótulo vira só "‹" (nome acessível `back.ariaLabel` ou "Voltar") e `action: { label, run }` põe um botão de texto à direita;
 * - seleção: "Cancelar · N selecionados · Concluir".
 * Nunca tem "+" nem avatar (estão na barra de baixo).
 */
/**
 * Telas de dentro: "‹ voltar · título no centro · ⋯". As pontas têm no mínimo o conteúdo e dividem o resto por igual, então o título fica
 * CENTRADO na tela quando cabe; só quando o espaço acaba é que o miolo encolhe (e o nome do título é cortado, nunca o final).
 */
export const INNER_COLUMNS = "minmax(max-content, 1fr) minmax(0, max-content) minmax(max-content, 1fr)";
const TITLE_STYLE = { ...G, fontSize: 17, fontWeight: 600, color: T.ink, whiteSpace: "nowrap" };

/**
 * Título do cartão no topo: o nome é a peça elástica (reticências) e o final ("••4821") nunca encolhe, então se algo corta é o nome e
 * os ÚLTIMOS dígitos ficam. A mesma regra da carteira. `last4` ausente = título comum.
 */
function CardTopTitle({ title, last4, swatch, hidden = false }) {
  const suffix = last4 ? ` ••${last4}` : null;
  const name = suffix && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
  const tail = suffix && title.endsWith(suffix) ? suffix.trim() : null;
  return (
    <span data-testid="top-bar-title" aria-hidden={hidden ? "true" : undefined}
      style={{ display: "inline-flex", alignItems: "baseline", justifySelf: "center", minWidth: 0, maxWidth: "100%", gap: SPACE[4], visibility: hidden ? "hidden" : "visible" }}>
      {swatch ? <span data-testid="top-bar-swatch" aria-hidden="true" style={{ alignSelf: "center", width: SIZE.swatchMd, height: SIZE.swatchMd, marginRight: SPACE[4], borderRadius: SPACE[2], background: swatch, flex: "none" }} /> : null}
      <b style={{ ...TITLE_STYLE, flex: "0 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{name}</b>
      {tail ? <b style={{ ...TITLE_STYLE, flex: "none" }}>{tail}</b> : null}
    </span>
  );
}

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
  const spec = menuActions && !Array.isArray(menuActions) ? menuActions : null;
  const hasMenu = spec ? true : menuActions?.length > 0;
  const menuEl = spec ? <SpecMenuButton spec={spec} /> : null;
  // Ação de texto à direita (ex.: "Cancelar" do cadastro de Dívidas), no lugar do "⋯". Sem `run` não desenha botão morto.
  const actionEl = config.action?.label && config.action.run
    ? <button type="button" onClick={stop(config.action.run)} style={{ ...textButton, justifySelf: "end" }}>{config.action.label}</button>
    : null;

  let row;
  if (selection) {
    row = (
      <>
        <button type="button" onClick={stop(selection.onCancel)} style={{ ...textButton, justifySelf: "start" }}>Cancelar</button>
        <b style={{ ...G, fontSize: 17, fontWeight: 600, color: T.ink }}>{selection.count === 1 ? "1 selecionado" : `${selection.count} selecionados`}</b>
        <button type="button" onClick={stop(selection.onDone)} style={{ ...textButton, justifySelf: "end", fontWeight: 700 }}>Concluir</button>
      </>
    );
  } else if (config.kind === "inner" && config.back) {
    row = (
      <>
        {/* "‹" sem rótulo (cadastro de Dívidas no celular): o nome acessível vem de `ariaLabel` ou "Voltar". */}
        <button type="button" onClick={stop(() => config.back?.run?.())} aria-label={config.back.label ? undefined : (config.back.ariaLabel ?? "Voltar")}
          style={{ ...G, display: "inline-flex", alignItems: "center", gap: 6, justifySelf: "start", minWidth: 44, height: TOP_BAR_ROW, padding: "0 8px", border: 0, background: "transparent", cursor: "pointer", fontSize: 17, fontWeight: 500, color: T.ink }}>
          <ChevronLeft size={22} aria-hidden="true" />
          {config.back.label}
        </button>
        {/* D-M1 (`largeTitle`): o nome é o título grande da própria tela; só sobe para a barra depois de rolar. */}
        <CardTopTitle title={config.title} last4={config.titleLast4} swatch={config.swatch} hidden={Boolean(config.largeTitle) && !scrolled} />
        {actionEl ?? (hasMenu ? (menuEl ?? <MenuButton actions={menuActions} width={config.menuWidth ?? undefined} />) : <span />)}
      </>
    );
  } else {
    row = (
      <>
        <span />
        <b style={{ ...G, fontSize: 17, fontWeight: 600, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.ink }}>{config.title}</b>
        {hasMenu ? (menuEl ?? <MenuButton actions={menuActions} width={config.menuWidth ?? undefined} />) : <span />}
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
        style={{ height: TOP_BAR_ROW, display: "grid", gridTemplateColumns: config.kind === "inner" && !selection ? INNER_COLUMNS : "1fr auto 1fr", columnGap: SPACE[8], alignItems: "center", padding: `0 ${SAFE_RIGHT_PAD} 0 ${SAFE_LEFT_PAD}`, cursor: "default" }}>
        {row}
      </div>
    </div>
  );
}
