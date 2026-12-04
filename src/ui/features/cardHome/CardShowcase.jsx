import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { useFocusTrap } from "../../components/useFocusTrap.js";
import { MOTION, ON_DARK, RADIUS, SPACE, T, cardArtGradient } from "../../tokens";
import { TYPE, WALLET_TYPE } from "../../typography";
import { showcasePage } from "../cards/model/wallet.js";
import { cardTitle } from "../cards/model/cardLabels.js";
import { ArtCircles, ConferirSeal, walletCardView } from "./WalletCardArt.jsx";
import { showcaseAreaFromViewport, showcaseGrid } from "./layout.js";

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const LEAVE_MS = MOTION.duration.d140;
const ENTER_MS = MOTION.duration.d220;
const WHEEL_LOCK_MS = MOTION.wheelMs;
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

/** Cartão da grade (TI.76) e a legenda sob ele (TI.77). */
function GridCard({ entry, today, onChoose, style }) {
  const v = walletCardView(entry, today);
  const white = { color: T.surface };
  const muted = { color: ON_DARK.muted };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, ...style }}>
      <button
        type="button"
        onClick={() => onChoose(entry.card.id)}
        aria-label={cardTitle(entry.card)}
        style={{ position: "relative", display: "block", width: "100%", maxWidth: 380, aspectRatio: "380 / 220", padding: 0, border: "none", borderRadius: RADIUS.card, overflow: "hidden", cursor: "pointer", background: cardArtGradient(v.color), boxShadow: T.dark, ...white }}
      >
        <ArtCircles />
        <span style={{ position: "absolute", left: 14, right: 14, top: 12, display: "flex", alignItems: "baseline", gap: SPACE[6], minWidth: 0 }}>
          <b style={{ ...WALLET_TYPE.gName, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</b>
          <span style={{ ...TYPE.rowMeta, ...muted }}>{v.last}</span>
          {v.conferir ? <ConferirSeal /> : null}
        </span>
        <b style={{ position: "absolute", left: 14, top: 56, ...WALLET_TYPE.gAmount }}>{v.amount}</b>
        <b style={{ position: "absolute", right: 14, bottom: 12, ...WALLET_TYPE.gBrand, ...muted }}>{v.brand ?? ""}</b>
      </button>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minHeight: 44, ...white }}> {/* tokens-ok: legenda de 44 (TI.77) */}
        <b style={CAPTION_NAME}>{v.name} {v.last}</b>
        <span style={{ ...TYPE.support, ...muted }}>{v.statusLabel.toLowerCase()}{v.amount === "—" ? "" : ` · ${v.amount}`}</span>
        {v.conferir ? <span style={{ ...TYPE.support, color: T.amberBorder }}>● Conferir limite</span> : null}
      </span>
    </div>
  );
}

/**
 * Vitrine "Ver todos os cartões" (TI.72–TI.79): véu `T.scrimDeep` sobre a área de conteúdo, faixa de título, "× Fechar", a grade paginada
 * (12/15/18 por página em 1440/1920/2560, N41) com legenda, "Próximos N" / "Anteriores" e o indicador "1 / 2" com pontos.
 * Paginar: roda (trava 550 ms), ↓/↑, PageDown/PageUp, deslizar > 40 px, e os botões. A página sai ±36 px em 140 ms e a nova entra em
 * 220 ms; as duas fases terminam por TIMER (nunca por `animationend`) e reduzir movimento troca sem saída. Esc, "Fechar" e o véu fecham;
 * o foco fica preso e volta a quem abriu. Escolher um cartão chama `onChoose(id)` e fecha.
 */
export function CardShowcase({ entries, today, onChoose, onClose, topOffset = 64, guardRelease = false }) {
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
  // Aberta com o dedo ainda embaixo (segurar/arrastar a carteira): o toque que SOLTA o dedo vira um clique sobre o que a vitrine pôs sob ele
  // e escolheria (ou fecharia) sem a pessoa ter tocado em nada. Até soltar (e um instante depois, o clique sintético) a vitrine não escolhe nem fecha por toque.
  const [armed, setArmed] = React.useState(!guardRelease);
  React.useEffect(() => {
    if (armed) return undefined;
    let timer = null;
    const release = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setArmed(true), RELEASE_GUARD_MS); };
    const events = ["pointerup", "pointercancel", "touchend", "touchcancel", "mouseup"];
    events.forEach((n) => window.addEventListener(n, release, { once: true, capture: true }));
    return () => { events.forEach((n) => window.removeEventListener(n, release, { capture: true })); window.clearTimeout(timer); };
  }, [armed]);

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
      <div aria-hidden="true" onClick={() => { if (armed) onClose(); }} style={{ position: "absolute", inset: 0, background: T.scrimDeep, opacity: opened ? 1 : 0, transition: reducedMotion() ? "none" : `opacity ${MOTION.duration.d220}ms linear` }} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Seus ${entries.length} cartões`}
        tabIndex={-1}
        onKeyDown={onKeyDown}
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
          style={{ position: "absolute", left: 48, right: 48, top: 88, bottom: 24, boxSizing: "border-box", padding: `${PAD.top}px ${PAD.right}px ${PAD.bottom}px ${PAD.left}px`, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 380px))`, justifyContent: "center", alignContent: "center", columnGap: SPACE[24], rowGap: SPACE[20] }}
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
