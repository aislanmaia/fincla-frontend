import React, { useEffect, useState } from "react";

import { Badge } from "../../components/primitives.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { ON_DARK, RADIUS, SPACE, T, WALLET, cardArtGradient } from "../../tokens";
import { TYPE, WALLET_TYPE } from "../../typography";
import { brandName, purchaseTodayShort } from "../cards/model/cardLabels.js";
import { ABSENT, fmtCents, monthName } from "../cards/model/format.js";
import { invoiceSituation } from "../cards/model/invoiceStatus.js";
import { limitLine, limitState } from "../cards/model/limit.js";
import { useElementWidth } from "../cards/model/hooks/useElementWidth.js";
import { lastForms, measureText, pickLastForm, pickMetaPlacement } from "./walletNameRow.js";

/** TI.27: a etiqueta da faixa é a situação CURTA (a frase "Vencida há 10 dias" não cabe ao lado do nome e do valor). */
const SHORT_STATUS = { paid: "Paga", overdue: "Vencida", closed: "Fechada", open: "Aberta", empty: "Sem compras" };

const fontOf = (t) => `${t.fontWeight} ${t.fontSize}px ${t.fontFamily}`;
const SAFETY_PX = 3; // folga por medida: a fonte pode ainda não ter carregado quando o canvas mede
/** Largura do selo "Conferir" (TI.25): texto 11/700 + ponto 6 + 4 + pad 8 dos dois lados. */
const sealWidth = () => measureText("Conferir", fontOf(TYPE.verdict)) + 6 + SPACE[4] + 2 * SPACE[8] + SAFETY_PX;

/** Tudo o que a arte de um cartão diz (TI.23–TI.32), já como texto: o mesmo para a carteira (TI.22) e para a grade da vitrine (TI.76). */
export function walletCardView(entry, today) {
  const { card, focus, open } = entry;
  const currency = focus?.currency ?? card.currency ?? null;
  const limit = limitState(card);
  const line = limitLine(limit);
  const situation = focus ? invoiceSituation(focus, today) : { kind: "empty", label: "Sem compras neste ciclo" };
  // Valor ausente nunca vira zero: sem fatura em foco, ou sem total, o texto é "—".
  const amount = focus && focus.totalCents != null && !situation.kind.startsWith("empty") ? fmtCents(focus.totalCents, currency) : ABSENT;
  const invoiceLabel = focus ? `Fatura de ${monthName(focus.month)}` : null;
  return {
    color: card.color ?? null,
    name: card.description || brandName(card.brand) || "Cartão",
    last: lastForms(card.last4).full,
    lastShort: lastForms(card.last4).short,
    conferir: limit.state === "conferir",
    meta: purchaseTodayShort(card, { invoice: open ? { year: open.year, month: open.month } : null, today }),
    status: situation.kind,
    statusLabel: situation.label,
    statusShort: SHORT_STATUS[situation.kind] ?? situation.label,
    amount,
    invoiceLabel,
    limitShort: line.short,
    brand: brandName(card.brand),
  };
}

/** Sobreposição de dois círculos brancos da arte (TI.22): .10 (240, dir −60, topo −80) e .07 (220, dir 40, base −120). */
export function ArtCircles() {
  return (
    <>
      <span aria-hidden="true" style={{ position: "absolute", right: -60, top: -80, width: 240, height: 240, borderRadius: "50%", background: ON_DARK.decoA }} /> {/* tokens-ok: círculos decorativos da arte (TI.22) */}
      <span aria-hidden="true" style={{ position: "absolute", right: 40, bottom: -120, width: 220, height: 220, borderRadius: "50%", background: ON_DARK.decoB }} /> {/* tokens-ok: círculos decorativos da arte (TI.22) */}
    </>
  );
}

/** Selo "Conferir" com ponto (TI.25): só com o limite estourado. */
export function ConferirSeal() {
  return (
    <Badge variant="verdict" color={T.surface} bg={ON_DARK.chip}>
      <span aria-hidden="true" style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: T.amberBorder, marginRight: SPACE[4] }} />{/* tokens-ok: ponto de 6 (TI.25) */}
      Conferir
    </Badge>
  );
}

/**
 * Nome, final e selo (TI.23–TI.25) numa linha só, por regra: o nome é a única peça elástica (reticências); o final e o selo nunca encolhem e
 * ficam a 8 px um do outro. O final mostra sempre os ÚLTIMOS dígitos, inteiro ("••7710") se o nome cabe inteiro com ele, senão "••10"
 * (e só some se o nome inteiro não cabe com ele; ordem de preferência em `pickLastForm`). A escolha vem da largura medida da linha; ainda não medida, mostra tudo inteiro.
 */
export function WalletNameRow({ v }) {
  const [ref, avail] = useElementWidth();
  // As medidas dependem da fonte: quando ela carrega (ou `fonts.ready` resolve), a escolha é refeita.
  const [, setFontsTick] = useState(0);
  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : null;
    if (!fonts) return undefined;
    let alive = true;
    const redo = () => { if (alive) setFontsTick((n) => n + 1); };
    fonts.ready?.then(redo);
    fonts.addEventListener?.("loadingdone", redo);
    return () => { alive = false; fonts.removeEventListener?.("loadingdone", redo); };
  }, []);
  const gap = SPACE[8];
  const lastFont = fontOf(WALLET_TYPE.last);
  // Só mede quando há largura (sem ela, tudo inteiro): nada de canvas à toa no primeiro quadro.
  const form = avail == null || !v.last ? "full" : pickLastForm({
    avail, nameW: measureText(v.name, fontOf(WALLET_TYPE.name)) + SAFETY_PX, fullW: measureText(v.last, lastFont) + SAFETY_PX,
    shortW: measureText(v.lastShort, lastFont) + SAFETY_PX, sealW: v.conferir ? sealWidth() : 0, gap,
  });
  const last = form === "full" ? v.last : form === "short" || form === "short-ellipsis" ? v.lastShort : "";
  return (
    <span ref={ref} style={{ display: "flex", alignItems: "baseline", gap, minWidth: 0 }}>
      <b style={{ ...WALLET_TYPE.name, flex: "0 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</b>
      {last ? <span data-testid="wallet-last" style={{ ...WALLET_TYPE.last, color: ON_DARK.muted, flex: "none", whiteSpace: "nowrap" }}>{last}</span> : null}
      {v.conferir ? <span style={{ flex: "none", display: "inline-flex" }}><ConferirSeal /></span> : null}
    </span>
  );
}

/**
 * Arte do cartão da carteira (TI.22–TI.32): 380×220 (celular 358×176), degradê 135° da cor do cartão, raio `RADIUS.walletCard`.
 * Faixa superior (52): nome, final, selo Conferir, meta; à direita a etiqueta de situação e o valor. Corpo: "Fatura de {mês}" e o
 * valor grande. Base: limite curto e bandeira. Quando o cartão está atrás, só a faixa superior aparece (o resto fica coberto pelo da frente).
 */
export function WalletCardArt({ entry, today, isMobile = false, front = true }) {
  const v = walletCardView(entry, today);
  const [colRef, colW] = useElementWidth();
  // "compra hoje → fatura de …": só no cartão da frente (nos de trás só a faixa de cima aparece) e sempre inteira, nunca com reticências:
  // ao lado do nome se cabe na coluna, senão na própria linha abaixo da faixa.
  const metaW = v.meta && front && colW != null ? measureText(v.meta, fontOf(WALLET_TYPE.meta)) + SAFETY_PX : 0;
  const metaPlace = front && v.meta ? pickMetaPlacement({ colW, metaW }) : null;
  const metaStyle = { ...WALLET_TYPE.meta, color: ON_DARK.muted, whiteSpace: "nowrap", textAlign: "left" };
  const white = { color: T.surface };
  const muted = { color: ON_DARK.muted };
  return (
    <span style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: RADIUS.walletCard, background: cardArtGradient(v.color), boxShadow: T.pop, display: "block", ...white }}>
      <ArtCircles />
      <span style={{ position: "absolute", left: 20, right: 20, top: 0, height: isMobile ? WALLET.peekMobile : WALLET.peek, display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12] }}> {/* tokens-ok: faixa superior com lados 20 (TI.23) */}
        <span ref={colRef} style={{ display: "flex", flexDirection: "column", flex: "1 1 0", minWidth: 0, overflow: "hidden" }}>
          <WalletNameRow v={v} />
          {metaPlace === "beside" ? <span data-testid="wallet-meta" data-place="beside" style={metaStyle}>{v.meta}</span> : null}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[8], flex: "none" }}>
          <StatusPill status={v.status} label={v.statusShort} onArt />
          <b style={{ ...WALLET_TYPE.strip, whiteSpace: "nowrap" }}>{v.amount}</b>
        </span>
      </span>
      {metaPlace === "below" ? <span data-testid="wallet-meta" data-place="below" style={{ ...metaStyle, whiteSpace: "normal", position: "absolute", left: 20, right: 20, top: isMobile ? WALLET.peekMobile : WALLET.peek }}>{v.meta}</span> : null}
      <span style={{ position: "absolute", left: 20, top: isMobile ? 62 : 78, display: "flex", flexDirection: "column", gap: SPACE[2] }}> {/* tokens-ok: corpo da arte, topo 78 (TI.29) */}
        {v.invoiceLabel ? <span style={{ ...WALLET_TYPE.label, ...muted }}>{v.invoiceLabel}</span> : null}
        <b style={{ ...WALLET_TYPE.amount }}>{v.amount}</b>
      </span>
      <span style={{ position: "absolute", left: 20, right: 20, bottom: 18, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}> {/* tokens-ok: base a 18 (TI.31) */}
        <span style={{ ...WALLET_TYPE.foot, ...muted }}>{v.limitShort}</span>
        <b style={{ ...WALLET_TYPE.brand, ...muted }}>{v.brand ?? ""}</b>
      </span>
    </span>
  );
}
