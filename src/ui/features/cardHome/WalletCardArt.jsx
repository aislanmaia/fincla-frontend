import React from "react";

import { Badge } from "../../components/primitives.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { ON_DARK, RADIUS, SPACE, T, WALLET, cardArtGradient } from "../../tokens";
import { TYPE, WALLET_TYPE } from "../../typography";
import { brandName, purchaseTodayShort } from "../cards/model/cardLabels.js";
import { ABSENT, fmtCents, monthName } from "../cards/model/format.js";
import { invoiceSituation } from "../cards/model/invoiceStatus.js";
import { limitLine, limitState } from "../cards/model/limit.js";

/** TI.27: a etiqueta da faixa é a situação CURTA (a frase "Vencida há 10 dias" não cabe ao lado do nome e do valor). */
const SHORT_STATUS = { paid: "Paga", overdue: "Vencida", closed: "Fechada", open: "Aberta", empty: "Sem compras" };

/**
 * BUG-13: nome curto (até 8 caracteres) aparece inteiro: não encolhe; se a faixa estreita não comporta tudo, quem cede é o final (••1234), nunca o nome nem o selo.
 * Nome mais longo só cede (reticências) depois que o final chegou ao piso; sem espaço nem para o piso, é ele que cede.
 */
const NAME_PRIORITY_CHARS = 8;
// O final encolhe muito mais depressa que o nome: o espaço que falta sai dele (até o piso) antes de tocar o nome. (Soma de fatores < 1 faria o flex encolher só uma fração do que falta.)
const LAST_SHRINK = 1000;
const LAST_FLOOR_EM = 1.9; // tokens-ok: "••" + 2 dígitos (13/400 tabular) = piso visível do final com nome longo
/** Final (••NNNN): nome curto tem prioridade e o final pode sumir (faixa estreita); com nome longo ele guarda o piso "••" + 2 dígitos (cortado limpo, sem reticências no meio dos pontos). */
const lastFlex = (name) => (Array.from(name).length <= NAME_PRIORITY_CHARS
  ? { flex: `0 ${LAST_SHRINK} auto`, minWidth: 0, textOverflow: "ellipsis" }
  : { flex: `0 ${LAST_SHRINK} auto`, minWidth: `${LAST_FLOOR_EM}em`, textOverflow: "clip" });
const nameFlex = (name) => (Array.from(name).length <= NAME_PRIORITY_CHARS
  ? { flex: "0 0 auto" }
  : { flex: "0 1 auto", minWidth: 0 });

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
    last: card.last4 ? `••${card.last4}` : "",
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
 * Arte do cartão da carteira (TI.22–TI.32): 380×220 (celular 358×176), degradê 135° da cor do cartão, raio `RADIUS.walletCard`.
 * Faixa superior (52): nome, final, selo Conferir, meta; à direita a etiqueta de situação e o valor. Corpo: "Fatura de {mês}" e o
 * valor grande. Base: limite curto e bandeira. Quando o cartão está atrás, só a faixa superior aparece (o resto fica coberto pelo da frente).
 */
export function WalletCardArt({ entry, today, isMobile = false }) {
  const v = walletCardView(entry, today);
  const white = { color: T.surface };
  const muted = { color: ON_DARK.muted };
  return (
    <span style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: RADIUS.walletCard, background: cardArtGradient(v.color), boxShadow: T.pop, display: "block", ...white }}>
      <ArtCircles />
      <span style={{ position: "absolute", left: 20, right: 20, top: 0, height: isMobile ? WALLET.peekMobile : WALLET.peek, display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12] }}> {/* tokens-ok: faixa superior com lados 20 (TI.23) */}
        <span style={{ display: "flex", flexDirection: "column", flex: "1 1 0", minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "baseline", gap: SPACE[8], minWidth: 0 }}>
            <b style={{ ...WALLET_TYPE.name, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", ...nameFlex(v.name) }}>{v.name}</b>
            <span style={{ ...WALLET_TYPE.last, ...muted, overflow: "hidden", whiteSpace: "nowrap", ...lastFlex(v.name) }}>{v.last}</span>
            {v.conferir ? <ConferirSeal /> : null}
          </span>
          {v.meta ? <span style={{ ...WALLET_TYPE.meta, ...muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v.meta}</span> : null}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[8], flex: "none" }}>
          <StatusPill status={v.status} label={v.statusShort} onArt />
          <b style={{ ...WALLET_TYPE.strip, whiteSpace: "nowrap" }}>{v.amount}</b>
        </span>
      </span>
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
