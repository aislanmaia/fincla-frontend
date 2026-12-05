import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { useFocusTrap } from "../../components/useFocusTrap.js";
import { MOTION, ON_DARK, RADIUS, SPACE, T, cardArtGradient } from "../../tokens";
import { TYPE, WALLET_TYPE } from "../../typography";
import { showcasePage } from "../cards/model/wallet.js";
import { cardTitle } from "../cards/model/cardLabels.js";
import { StatusPill } from "../../components/StatusPill.jsx";
import { ArtCircles, ConferirSeal, WalletNameRow, walletCardView } from "./WalletCardArt.jsx";
import { BOTTOM_BAR_HEIGHT } from "../../layouts/BottomTabBar.jsx";
import { showcaseAreaFromViewport, showcaseGrid } from "./layout.js";

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const LEAVE_MS = MOTION.duration.d140;
const ENTER_MS = MOTION.duration.d220;
const WHEEL_LOCK_MS = MOTION.wheelMs;
const SLIDE_IN_MS = MOTION.duration.d320;
const SLIDE_OUT_MS = MOTION.duration.d220;
// Véu .86 sobre o fundo opaco da página (aprovado pelo Owner, 04/12): nada da página aparece por trás nem colide com as legendas.
const VEIL = `linear-gradient(rgba(15,15,13,0.86), rgba(15,15,13,0.86)), ${T.bg}`; // tokens-ok: véu .86 da vitrine (TI.72 revisto)
const RELEASE_GUARD_MS = 350; // o clique sintético chega logo depois de soltar o dedo; folga curta, longa demais seria um toque perdido
const CAPTION_NAME = { ...TYPE.rowName, fontWeight: 700 }; // tokens-ok: nome em negrito na legenda (TI.77)
const PAD = { top: 28, right: 72, bottom: 28, left: 28 }; // tokens-ok: pad da grade da vitrine (TI.75)

/** Medida da grade (largura e altura úteis, sem o pad) por `ResizeObserver` quando existe e pelo redimensionar da janela; `null` até medir. */
function useGridArea(ref) {
  const [area, setArea] = React.useState(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = el.clientWidth - PAD.left - PAD.right;
      const h = el.clientHeight - PAD.top - PAD.bottom;
      setArea(w > 0 && h > 0 ? { areaWidth: w, areaHeight: h } : null);
    };
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [ref]);
  return area;
}

/**
 * Aberta com o dedo ainda embaixo (segurar/arrastar a carteira): o toque que SOLTA o dedo vira um clique sobre o que a vitrine pôs sob ele
 * e escolheria (ou fecharia) sem a pessoa ter tocado em nada. Até soltar (e um instante depois, o clique sintético) a vitrine não escolhe nem fecha por toque.
 */
function useReleaseGuard(guardRelease) {
  const [armed, setArmed] = React.useState(!guardRelease);
  React.useEffect(() => {
    if (armed) return undefined;
    let timer = null;
    const release = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setArmed(true), RELEASE_GUARD_MS); };
    const events = ["pointerup", "pointercancel", "touchend", "touchcancel", "mouseup"];
    events.forEach((n) => window.addEventListener(n, release, { once: true, capture: true }));
    return () => { events.forEach((n) => window.removeEventListener(n, release, { capture: true })); window.clearTimeout(timer); };
  }, [armed]);
  return armed;
}

/** Só o fundo de verdade fecha (o vão entre itens, a margem da lista, o véu): nunca um item, nem a legenda dele (que é parte do botão). */
function backdropClose(armed, onClose) {
  return (e) => {
    const t = e.target;
    if (armed && (t === e.currentTarget || t.dataset?.testid === "showcase-grid" || t.dataset?.testid === "showcase-scroll")) onClose();
  };
}

/** Cartão da grade (TI.76) e a legenda sob ele (TI.77). */
function GridCard({ entry, today, onChoose, style }) {
  const v = walletCardView(entry, today);
  const white = { color: T.surface };
  const muted = { color: ON_DARK.muted };
  return (
    <button type="button" data-showcase-card={entry.card.id} onClick={() => onChoose(entry.card.id)} aria-label={cardTitle(entry.card)}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, padding: 0, border: "none", background: "transparent", textAlign: "left", cursor: "pointer", font: "inherit", ...style }}>
      <span data-testid="showcase-art"
        style={{ position: "relative", display: "block", width: "100%", maxWidth: 380, aspectRatio: "380 / 220", padding: 0, border: "none", borderRadius: RADIUS.card, overflow: "hidden", background: cardArtGradient(v.color), boxShadow: T.dark, ...white }}
      >
        <ArtCircles />
        {/* Em fluxo (nome · valor · bandeira): entre a base do valor e o topo da bandeira sobram sempre ≥ 12, em qualquer largura de cartão (Owner 04/12). */}
        <span style={{ position: "absolute", inset: 0, padding: "12px 14px", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "stretch", gap: SPACE[12], textAlign: "left" }}> {/* tokens-ok: pad 12 14 da arte da grade (TI.76) */}
          <span style={{ display: "flex", alignItems: "baseline", gap: SPACE[6], minWidth: 0 }}>
            <b style={{ ...WALLET_TYPE.gName, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</b>
            <span style={{ ...TYPE.rowMeta, ...muted }}>{v.last}</span>
            {v.conferir ? <ConferirSeal /> : null}
          </span>
          <b data-testid="grid-amount" style={{ ...WALLET_TYPE.gAmount, marginTop: "auto", whiteSpace: "nowrap" }}>{v.amount}</b>
          <b data-testid="grid-brand" style={{ ...WALLET_TYPE.gBrand, ...muted, alignSelf: "flex-end" }}>{v.brand ?? ""}</b>
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minHeight: 44, ...white }}> {/* tokens-ok: legenda de 44 (TI.77) */}
        <b style={CAPTION_NAME}>{v.name} {v.last}</b>
        <span style={{ ...TYPE.support, ...muted }}>{v.statusLabel.toLowerCase()}{v.amount === "—" ? "" : ` · ${v.amount}`}</span>
        {v.conferir ? <span style={{ ...TYPE.support, color: T.amberBorder }}>● Conferir limite</span> : null}
      </span>
    </button>
  );
}

/**
 * Vitrine "Ver todos os cartões" (TI.72–TI.79): véu `T.scrimDeep` sobre a área de conteúdo, faixa de título, "× Fechar", a grade paginada
 * (12/15/18 por página em 1440/1920/2560, N41) com legenda, "Próximos N" / "Anteriores" e o indicador "1 / 2" com pontos.
 * Paginar: roda (trava 550 ms), ↓/↑, PageDown/PageUp, deslizar > 40 px, e os botões. A página sai ±36 px em 140 ms e a nova entra em
 * 220 ms; as duas fases terminam por TIMER (nunca por `animationend`) e reduzir movimento troca sem saída. Esc, "Fechar" e o véu fecham;
 * o foco fica preso e volta a quem abriu. Escolher um cartão chama `onChoose(id)` e fecha.
 */
function GridShowcase({ entries, today, onChoose, onClose, topOffset = 64, guardRelease = false }) {
  const gridRef = React.useRef(null);
  const dialogRef = React.useRef(null);
  const area = useGridArea(gridRef);
  const fallback = React.useMemo(() => (typeof window === "undefined" ? { areaWidth: 0, areaHeight: 0 } : showcaseAreaFromViewport(window.innerWidth, window.innerHeight)), []);
  const { perPage, cols } = showcaseGrid(area, fallback);
  const [page, setPage] = React.useState(1);
  const [phase, setPhase] = React.useState("in"); // in (entrando na abertura) | idle | out | enter-from
  const [direction, setDirection] = React.useState(1);
  const timers = React.useRef([]);
  const lockedUntil = React.useRef(0);
  const touchStart = React.useRef(null);
  const info = showcasePage({ total: entries.length, perPage, page });
  const visible = entries.slice(info.start, info.end);
  const [opened, setOpened] = React.useState(reducedMotion());
  const armed = useReleaseGuard(guardRelease);

  useFocusTrap(dialogRef, true);
  React.useEffect(() => { dialogRef.current?.focus(); }, []);

  React.useEffect(() => {
    const t = window.setTimeout(() => { setOpened(true); setPhase("idle"); }, 20);
    return () => window.clearTimeout(t);
  }, []);
  React.useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  React.useEffect(() => { if (page !== info.page) setPage(info.page); }, [info.page, page]);

  const go = (delta) => {
    const target = info.page + delta;
    if (target < 1 || target > info.pages) return;
    if (Date.now() < lockedUntil.current) return;
    lockedUntil.current = Date.now() + WHEEL_LOCK_MS;
    setDirection(delta);
    if (reducedMotion()) { setPage(target); return; }
    setPhase("out");
    timers.current.push(window.setTimeout(() => {
      setPage(target);
      setPhase("enter-from");
      timers.current.push(window.setTimeout(() => {
        setPhase("idle");
      }, ENTER_MS + MOTION.stagger.small * 6));
    }, LEAVE_MS));
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); go(1); }
    if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); go(-1); }
  };
  const itemStyle = (i) => {
    const offset = phase === "out" ? -36 * direction : phase === "enter-from" ? 40 * direction : 0; // tokens-ok: saída ±36 e entrada ±40 (SPEC §2.M)
    const settled = phase === "idle" || phase === "in" ? 0 : offset;
    return {
      transform: `translateY(${settled}px)${!opened ? " scale(0.7)" : ""}`,
      opacity: phase === "out" || !opened ? 0 : 1,
      transition: reducedMotion() ? "none" : phase === "out" ? `transform ${LEAVE_MS}ms ${MOTION.ease.exit}, opacity ${LEAVE_MS}ms ${MOTION.ease.exit}` : `transform ${opened && phase === "idle" ? ENTER_MS : 420}ms ${MOTION.ease.pop} ${Math.min(i, 8) * MOTION.stagger.base}ms, opacity ${ENTER_MS}ms ${MOTION.ease.easeOut} ${Math.min(i, 8) * MOTION.stagger.base}ms`,
    };
  };
  const dots = Array.from({ length: info.pages }, (_, i) => i + 1);
  const left = typeof document !== "undefined" ? 0 : 0;

  return createPortal(
    <div data-testid="card-showcase" style={{ position: "fixed", top: topOffset, left, right: 0, bottom: 0, zIndex: 60 }}>
      <div aria-hidden="true" data-testid="showcase-veil" onClick={() => { if (armed) onClose(); }} style={{ position: "absolute", inset: 0, background: VEIL, opacity: opened ? 1 : 0, transition: reducedMotion() ? "none" : `opacity ${MOTION.duration.d220}ms linear` }} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Seus ${entries.length} cartões`}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onClick={backdropClose(armed, onClose)}
        onWheel={(e) => { if (Math.abs(e.deltaY) > 4) go(e.deltaY > 0 ? 1 : -1); }}
        onTouchStart={(e) => { touchStart.current = e.touches[0].clientY; }}
        onTouchEnd={(e) => { const dy = touchStart.current == null ? 0 : touchStart.current - e.changedTouches[0].clientY; touchStart.current = null; if (Math.abs(dy) > MOTION.swipePx) go(dy > 0 ? 1 : -1); }}
        style={{ position: "absolute", inset: 0, outline: "none", opacity: opened ? 1 : 0, transition: reducedMotion() ? `opacity ${MOTION.duration.d140}ms linear` : `opacity ${MOTION.duration.d160}ms linear` }}
      >
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 80, background: T.ink, color: T.surface, display: "flex", alignItems: "center", justifyContent: "space-between", paddingLeft: 52, paddingRight: 28, boxSizing: "border-box" }}> {/* tokens-ok: faixa do título 80, texto a 52, fechar a 28 (TI.73, TI.74) */}
          <span style={{ display: "flex", alignItems: "baseline", gap: SPACE[10] }}>
            <b style={{ ...TYPE.drawerTitle }}>Seus {entries.length} cartões</b>
            <span style={{ ...TYPE.support, color: ON_DARK.muted }}>· escolha um para pôr na frente</span>
          </span>
          <Btn variant="secondary" size="lg" onClick={onClose} style={{ borderColor: T.surface, borderRadius: RADIUS.pill, boxShadow: T.pop }}>
            <X size={16} aria-hidden="true" />Fechar
          </Btn>
        </div>
        <div
          ref={gridRef}
          data-testid="showcase-grid"
          style={{ position: "absolute", left: 48, right: 48, top: 88, bottom: 24, boxSizing: "border-box", padding: `${PAD.top}px ${PAD.right}px ${PAD.bottom}px ${PAD.left}px`, display: "grid", gridTemplateColumns: `repeat(${Math.max(1, Math.min(cols, visible.length))}, minmax(0, 380px))`, justifyContent: "center", alignContent: "center", columnGap: SPACE[24], rowGap: SPACE[20] }}
        >
          {visible.map((entry, i) => <GridCard key={entry.card.id} entry={entry} today={today} onChoose={(id) => { if (!armed) return; onChoose(id); onClose(); }} style={itemStyle(i)} />)}
        </div>
        {info.page > 1 ? (
          <Btn variant="secondary" size="lg" onClick={() => go(-1)} style={{ position: "absolute", top: 92, left: "50%", transform: "translateX(-50%)", background: ON_DARK.btn, color: T.surface, borderColor: "transparent", borderRadius: RADIUS.pill }}>
            <ChevronUp size={18} aria-hidden="true" />Anteriores
          </Btn>
        ) : null}
        {info.nextLabel ? (
          <Btn variant="secondary" size="lg" onClick={() => go(1)} style={{ position: "absolute", bottom: 28, left: "50%", transform: "translateX(-50%)", background: ON_DARK.btn, color: T.surface, borderColor: "transparent", borderRadius: RADIUS.pill }}>
            {info.nextLabel}<ChevronDown size={18} aria-hidden="true" />
          </Btn>
        ) : null}
        {info.pages > 1 ? (
          <div style={{ position: "absolute", right: 24, top: "50%", transform: "translateY(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[8], color: T.surface }}>
            <span aria-label={`Página ${info.page} de ${info.pages}`} style={{ ...TYPE.bubble }}>{info.indicator}</span>
            {dots.map((n) => (
              <span key={n} aria-hidden="true" data-dot={n} data-active={n === info.page} style={{ width: 8, height: n === info.page ? 22 : 8, borderRadius: RADIUS.pill, background: n === info.page ? T.surface : ON_DARK.dot, transition: reducedMotion() ? "none" : `height ${MOTION.duration.d200}ms ${MOTION.ease.easeOut}` }} /> /* tokens-ok: ponto 8×8, ativo 8×22 (TI.79) */
            ))}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Legenda do cartão no celular: a parte da situação depois do "·" ("Aberta · fecha em 3 dias" → "fecha em 3 dias"), em minúscula. */
export function mobileLegend(statusLabel) {
  const text = String(statusLabel ?? "").split(" · ").pop().trim();
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "";
}

/** Ordem da vitrine no celular: o da frente primeiro, depois a ordem da carteira. */
export function mobileShowcaseOrder(entries, frontId) {
  const front = entries.find((e) => e.card.id === frontId);
  return front ? [front, ...entries.filter((e) => e !== front)] : entries;
}

/** Cartão grande da coluna do celular (opção A): nome ••final e etiqueta em cima; "Fatura de {mês}" e valor; limite e bandeira na última linha. */
function MobileCard({ entry, today, isFront, onChoose }) {
  const v = walletCardView(entry, today);
  const muted = { color: ON_DARK.muted };
  const legend = mobileLegend(v.statusLabel);
  const limit = v.conferir ? "● Conferir limite" : v.limitShort;
  return (
    <button type="button" data-showcase-card={entry.card.id} data-front={isFront ? "true" : "false"} aria-label={cardTitle(entry.card)} onClick={() => onChoose(entry.card.id)}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[8], padding: 0, border: "none", background: "transparent", textAlign: "left", cursor: "pointer", color: T.surface, flex: "none", touchAction: "manipulation" }}>
      <span data-testid="showcase-art" style={{ position: "relative", display: "flex", flexDirection: "column", boxSizing: "border-box", height: 196, padding: "14px 16px", overflow: "hidden", borderRadius: RADIUS.walletCard, background: cardArtGradient(v.color), boxShadow: isFront ? `0 0 0 3px ${T.surface}, ${T.dark}` : T.dark }}> {/* tokens-ok: arte de 196 e pad 14 16 (prancha VitrineCelular0412, opção A) */}
        <ArtCircles />
        <span style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8] }}>
          <span style={{ flex: 1, minWidth: 0 }}><WalletNameRow v={{ ...v, conferir: false }} /></span>
          <span style={{ flex: "none" }}><StatusPill status={v.status} label={v.statusShort} onArt /></span>
        </span>
        {v.invoiceLabel ? <span style={{ position: "relative", marginTop: "auto", ...WALLET_TYPE.label, ...muted }}>{v.invoiceLabel}</span> : <span style={{ marginTop: "auto" }} />}
        <b data-testid="showcase-amount" style={{ position: "relative", ...WALLET_TYPE.amount, whiteSpace: "nowrap" }}>{v.amount}</b>
        <span style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], marginTop: SPACE[10] }}>
          <span style={{ ...WALLET_TYPE.foot, ...muted, minWidth: 0 }}>{limit}</span>
          <b style={{ ...WALLET_TYPE.brand, ...muted, flex: "none" }}>{v.brand ?? ""}</b>
        </span>
      </span>
      <span style={{ ...TYPE.support, ...(isFront ? { color: T.surface } : muted) }}>
        {isFront ? <><b style={{ fontWeight: 600 }}>Na frente agora</b>{legend ? ` · ${legend}` : ""}</> : legend}{/* tokens-ok: destaque 600 da legenda (prancha 04/12) */}
      </span>
    </button>
  );
}

/**
 * Vitrine no celular (opção A, 04/12): o véu cobre só o meio (abaixo do topo, acima da barra de baixo); faixa do título em `T.ink`; os cartões em coluna,
 * grandes, rolando (sem páginas); o da frente primeiro, com contorno branco de 3 e "Na frente agora" na legenda.
 */
function MobileShowcase({ entries, today, frontId, onChoose, onClose, topOffset = 64, guardRelease = false }) {
  const dialogRef = React.useRef(null);
  const armed = useReleaseGuard(guardRelease);
  useFocusTrap(dialogRef, true);
  React.useEffect(() => { dialogRef.current?.focus(); }, []);
  // Desce de baixo da barra do topo ao abrir e sobe de volta ao fechar (Owner 04/12); sem movimento com "reduzir movimento".
  const still = reducedMotion();
  const [stage, setStage] = React.useState(still ? "in" : "enter");
  const leaveTimer = React.useRef(null);
  React.useEffect(() => {
    if (still) return undefined;
    const t = window.setTimeout(() => setStage("in"), 20);
    return () => window.clearTimeout(t);
  }, [still]);
  React.useEffect(() => () => window.clearTimeout(leaveTimer.current), []);
  const leave = (then) => {
    if (stage === "out") return;
    if (still) { then(); return; }
    setStage("out");
    leaveTimer.current = window.setTimeout(then, SLIDE_OUT_MS);
  };
  const close = () => leave(onClose);
  const ordered = mobileShowcaseOrder(entries, frontId);
  const onKeyDown = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const shown = stage === "in";
  const panelMotion = still ? "none" : shown ? `transform ${SLIDE_IN_MS}ms ${MOTION.ease.sheet}` : `transform ${SLIDE_OUT_MS}ms ${MOTION.ease.exit}`;
  const veilMotion = still ? "none" : `opacity ${shown ? SLIDE_IN_MS : SLIDE_OUT_MS}ms linear`;
  return createPortal(
    <div data-testid="card-showcase" data-mobile="true" data-stage={stage} style={{ position: "fixed", top: topOffset, left: 0, right: 0, bottom: `calc(${BOTTOM_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`, zIndex: 60, overflow: "hidden" }}> {/* tokens-ok: termina acima da barra de baixo */}
      <div aria-hidden="true" onClick={() => { if (armed) close(); }} style={{ position: "absolute", inset: 0, background: VEIL, opacity: shown ? 1 : 0, transition: veilMotion }} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Seus ${entries.length} cartões`} tabIndex={-1} onKeyDown={onKeyDown} onClick={backdropClose(armed, close)}
        style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", outline: "none", transform: shown ? "translateY(0)" : "translateY(-100%)", transition: panelMotion, pointerEvents: stage === "out" ? "none" : "auto" }}>
        <div style={{ background: T.ink, color: T.surface, padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12] }}> {/* tokens-ok: faixa do título, pad 14 16 (prancha 04/12) */}
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <b style={{ ...TYPE.drawerTitle }}>Seus {entries.length} cartões</b>
            <span style={{ ...TYPE.support, color: ON_DARK.muted }}>Toque num cartão para pôr na frente</span>
          </span>
          <Btn variant="secondary" size="lg" onClick={close} style={{ flex: "none", borderColor: T.surface, borderRadius: RADIUS.pill }}><X size={16} aria-hidden="true" />Fechar</Btn>
        </div>
        <div data-testid="showcase-scroll" className="fincla-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: SPACE[20] }}> {/* tokens-ok: pad 20 24 (prancha 04/12) */}
          {ordered.map((entry) => <MobileCard key={entry.card.id} entry={entry} today={today} isFront={entry.card.id === frontId} onChoose={(id) => { if (!armed) return; leave(() => { onChoose(id); onClose(); }); }} />)}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Vitrine "Ver todos os cartões": coluna rolando no celular (`isMobile`); grade paginada no computador. */
export function CardShowcase({ isMobile = false, ...props }) {
  return isMobile ? <MobileShowcase {...props} /> : <GridShowcase {...props} />;
}
