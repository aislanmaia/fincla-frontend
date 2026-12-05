import React from "react";

import { MOTION, RADIUS, T, WALLET, ringGlow } from "../../tokens";
import { cardTitle } from "../cards/model/cardLabels.js";
import { WalletCardArt } from "./WalletCardArt.jsx";

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Posição de cada cartão da pilha por lugar `j` (0 = frente): 3 visíveis; os outros ficam parados, invisíveis e inertes (TI.22). */
export function slotOf(j, { isMobile = false, count = WALLET.visible } = {}) {
  const peek = isMobile ? WALLET.peekMobile : WALLET.peek;
  if (j >= WALLET.visible) return { y: 0, scale: 0.88, opacity: 0, z: 0, visible: false }; // tokens-ok: escala dos cartões fora da pilha (TI.22)
  // Com menos cartões que a pilha cheia, a frente sobe: nada de vão vazio acima (1 cartão = sem faixa de trás).
  const depth = Math.max(1, Math.min(count, WALLET.visible));
  return { y: (depth - 1 - j) * peek, scale: 1 - WALLET.scaleStep * j, opacity: 1, z: 10 - j, visible: true };
}

const SWAP_AT = MOTION.duration.d140;
const SETTLE_AT = MOTION.duration.d460;
const FADE_MS = MOTION.duration.d120;

/**
 * Carteira animada (TI.21, TI.22; SPEC §2.M). `entries` = [{ card, focus, open }] em ordem fixa; `frontId` o cartão da frente
 * (o pai manda; trocar a prop anima). Tocar num cartão de trás: ele salta (140 ms), a frente afunda para a vaga dele e ele pousa
 * (320 ms, mola); os outros ficam parados. Tocar outro no meio cancela os timers e redireciona. Termina por TIMER (nunca por
 * `animationend`): `onSettled(id)` chega 460 ms depois do toque (120 ms com reduzir movimento, onde a carteira só esmaece, troca
 * e reaparece). `onPhase("moving" | "idle")` diz ao pai quando esmaecer o que depende do cartão (fatura, limite, compras, parcelas).
 * Segurar 450 ms ou arrastar ↓ mais de 36 px abre a vitrine (`onOpenShowcase({ held: true })`: o dedo ainda está embaixo, então o toque
 * que o solta não pode escolher o cartão que a vitrine pôs sob ele).
 */
export function WalletStack({ entries, frontId, today, isMobile = false, onPick, onSettled, onPhase, onOpenShowcase }) {
  const ids = entries.map((e) => e.card.id);
  const [order, setOrder] = React.useState(() => arrange(ids, frontId));
  const [lift, setLift] = React.useState(null);
  const [moved, setMoved] = React.useState({ picked: null, sank: null });
  const [fade, setFade] = React.useState(false);
  const [hover, setHover] = React.useState(null);
  const timers = React.useRef([]);
  const pendingRef = React.useRef(null);
  const gesture = React.useRef({ timer: null, startY: null, fired: false });
  const idsKey = ids.join(",");

  const clearTimers = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
  const later = (fn, ms) => { timers.current.push(window.setTimeout(fn, ms)); };

  // O conjunto de cartões mudou (outra organização, cartão novo, arquivado): a pilha refaz a ordem na hora, sem animar.
  React.useEffect(() => {
    clearTimers();
    pendingRef.current = null;
    setOrder(arrange(ids, frontId));
    setLift(null);
    setMoved({ picked: null, sank: null });
    setFade(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  // O pai trocou o cartão da frente: anima do lugar atual até lá.
  React.useEffect(() => {
    if (order[0] === frontId || !ids.includes(frontId)) return undefined;
    // Interrupção: termina a troca que estava no ar antes de começar a nova.
    if (pendingRef.current) setOrder(pendingRef.current);
    clearTimers();
    const from = pendingRef.current ?? order;
    const target = frontId;
    const swapped = swapWithFront(from, target);
    pendingRef.current = swapped;
    onPhase?.("moving");
    if (reducedMotion()) {
      setFade(true);
      later(() => { setOrder(swapped); pendingRef.current = null; setFade(false); onSettled?.(target); onPhase?.("idle"); }, FADE_MS);
      return undefined;
    }
    setLift(target);
    later(() => { setLift(null); setMoved({ picked: target, sank: from[0] }); setOrder(swapped); pendingRef.current = null; }, SWAP_AT);
    later(() => { setMoved({ picked: null, sank: null }); onSettled?.(target); onPhase?.("idle"); }, SETTLE_AT);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frontId]);

  React.useEffect(() => () => { clearTimers(); window.clearTimeout(gesture.current.timer); }, []);

  const byId = new Map(entries.map((e) => [e.card.id, e]));
  const depth = Math.max(1, Math.min(entries.length, WALLET.visible));
  const height = (isMobile ? WALLET.hMobile : WALLET.h) + (depth - 1) * (isMobile ? WALLET.peekMobile : WALLET.peek);
  const cardH = isMobile ? WALLET.hMobile : WALLET.h;

  const onPointerDown = (e) => {
    gesture.current = { timer: window.setTimeout(() => { gesture.current.fired = true; onOpenShowcase?.({ held: true }); }, MOTION.holdMs), startY: e.clientY, fired: false };
  };
  const onPointerMove = (e) => {
    const g = gesture.current;
    if (g.startY == null || g.fired) return;
    if (e.clientY - g.startY > MOTION.dragPx) { window.clearTimeout(g.timer); g.fired = true; onOpenShowcase?.({ held: true }); }
  };
  const endGesture = () => { window.clearTimeout(gesture.current.timer); gesture.current.startY = null; };

  return (
    <div
      role="group"
      aria-label={`Carteira com ${entries.length} ${entries.length === 1 ? "cartão" : "cartões"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onPointerLeave={endGesture}
      style={{ position: "relative", width: isMobile ? "100%" : WALLET.w, height, opacity: fade ? 0 : 1, transition: reducedMotion() ? `opacity ${FADE_MS}ms linear` : "none", touchAction: "pan-y" }}
    >
      {order.map((id, j) => {
        const entry = byId.get(id);
        if (!entry) return null;
        const slot = slotOf(j, { isMobile, count: entries.length });
        const front = j === 0;
        const lifted = lift === id;
        const y = slot.y + (lifted ? -WALLET.lift : 0);
        const scale = lifted ? 1.04 : slot.scale * (hover === id && !front && slot.visible ? 1.04 : 1);
        const glow = hover === id && !front && slot.visible;
        const transition = reducedMotion()
          ? "none"
          : lifted ? `transform ${MOTION.duration.d140}ms ${MOTION.ease.easeOut}`
          : moved.picked === id ? `transform ${MOTION.duration.d320}ms ${MOTION.ease.spring}`
          : moved.sank === id ? `transform ${MOTION.duration.d300}ms ${MOTION.ease.inOut}, opacity ${MOTION.duration.d260}ms ${MOTION.ease.inOut}`
          : `transform ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}, box-shadow ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}`;
        return (
          <button
            key={id}
            type="button"
            data-wallet-card={id}
            data-slot={j}
            aria-pressed={front}
            aria-label={cardTitle(entry.card)}
            aria-hidden={slot.visible ? undefined : true}
            tabIndex={slot.visible && !front ? 0 : front ? 0 : -1}
            onClick={() => { if (gesture.current.fired) { gesture.current.fired = false; return; } if (!front && slot.visible) onPick?.(id); }}
            onMouseEnter={() => setHover(id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(id)}
            onBlur={() => setHover(null)}
            style={{
              position: "absolute", left: 0, right: 0, top: 0, height: cardH, padding: 0, border: "none", background: "transparent", borderRadius: RADIUS.walletCard, cursor: front ? "default" : "pointer",
              transform: `translateY(${y}px) scale(${scale})`, transformOrigin: "50% 100%", zIndex: lifted ? 20 : slot.z, opacity: slot.opacity,
              pointerEvents: slot.visible ? "auto" : "none", transition, outline: glow ? `3px solid ${entry.card.color ?? T.categoryNeutral}` : "none", outlineOffset: 3, boxShadow: glow ? ringGlow(entry.card.color) : "none",
            }}
          >
            <WalletCardArt entry={entry} today={today} isMobile={isMobile} front={front} />
          </button>
        );
      })}
    </div>
  );
}

/** Ordem com `frontId` na frente e os demais na ordem recebida. */
export function arrange(ids, frontId) {
  if (!ids.includes(frontId)) return ids;
  return [frontId, ...ids.filter((id) => id !== frontId)];
}

/** Só os dois trocam: `target` vai para a frente e a frente atual ocupa a vaga dele; os demais não mexem. */
export function swapWithFront(order, target) {
  const at = order.indexOf(target);
  if (at <= 0) return order;
  const next = [...order];
  [next[0], next[at]] = [next[at], next[0]];
  return next;
}
