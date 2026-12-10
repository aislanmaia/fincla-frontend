import React from "react";
import { ChartColumn, ChevronRight, FileText, Gauge, Plus } from "lucide-react";

import { Btn } from "../../../components/primitives.jsx";
import { MOBILE_PAD_BOTTOM } from "../../../layouts/mainScroll.js";
import { CARD_PAD, CONTROL_H, MOTION, RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { recurrenceNotice } from "./listModel.js";

export const EMPTY_TITLE = "Cadastre sua primeira dívida";
export const EMPTY_TEXT = "Financiamento, empréstimo, consignado, cheque especial ou dinheiro que alguém te emprestou. Você só digita os números; nenhum documento é pedido.";

const BASE_GAP = SPACE[12] - MOBILE_PAD_BOTTOM;
const GAP_LABEL = 40; // tokens-ok: mesmo vão do CTA ao rótulo de prévias em CardsEmptyState
const ART = { w: 240, h: 190 }; // tokens-ok: caixa da ilustração padrão do vazio
const ART_MOBILE = { w: 180, h: 136 }; // tokens-ok: caixa da ilustração no celular
const COLUMNS = ["85%", "72%", "58%", "42%", "24%"]; // tokens-ok: colunas decrescentes da miniatura de saldo/juros

const CSS = [
  `@keyframes fincla-debt-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}`,
  `@keyframes fincla-debt-in{from{opacity:0;transform:translate3d(0,-54px,0) rotate(-8deg)}to{opacity:1;transform:translate3d(0,0,0) rotate(-3deg)}}`,
  `.fincla-empty-cta:hover{opacity:1 !important;transform:translateY(-1px);box-shadow:${T.pop}}`,
  `.fincla-empty-cta:focus-visible,.fincla-empty-cta-sec:focus-visible{outline:3px solid ${T.blue} !important;outline-offset:3px !important}`,
].join("");

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Illustration({ isMobile, still }) {
  const box = isMobile ? ART_MOBILE : ART;
  const scale = box.h / ART.h;
  const line = (w) => <span style={{ display: "block", width: w, height: 7, borderRadius: 999, backgroundColor: T.border }} />; // tokens-ok: linhas geométricas do contrato na ilustração
  return (
    <div data-part="illustration" style={{ display: "flex", justifyContent: "center" }}>
      <div role="img" aria-label="Contrato de parcelas" style={{ position: "relative", width: box.w, height: box.h }}>
        <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, width: ART.w, height: ART.h, marginLeft: -ART.w / 2, transform: `scale(${scale})`, transformOrigin: "top center" }}>
          <div data-art="flap" style={{ position: "absolute", left: 14, right: 14, top: 88, height: 30, borderRadius: "18px 18px 8px 8px", backgroundColor: T.borderHov }} /> {/* tokens-ok: aba traseira da pasta */}
          <div
            data-art="sheet"
            style={{
              position: "absolute", left: 40, top: 18, width: 160, height: 112, borderRadius: 14, padding: 14, boxSizing: "border-box", // tokens-ok: folha do contrato 160×112 na ilustração
              backgroundColor: T.surface, border: `1px solid ${T.border}`, boxShadow: T.pop, transform: "rotate(-3deg)",
              display: "flex", flexDirection: "column", gap: SPACE[8],
              ...(still ? null : { animation: `fincla-debt-in ${MOTION.duration.d700}ms ${MOTION.ease.easeOut} 150ms both` }),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8] }}>
              <span style={{ width: 66, height: 12, borderRadius: 999, backgroundImage: `linear-gradient(135deg, ${T.darkPurple} 0%, ${T.blueBar} 100%)` }} /> {/* tokens-ok: cabeçalho colorido do contrato */}
              <span style={{ width: 20, height: 10, borderRadius: 999, backgroundColor: T.greenBar }} /> {/* tokens-ok: selo verde de parcela paga na ilustração */}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
              {line("92%")}
              {line("74%")}
              {line("56%")}
            </div>
          </div>
          <div data-art="pocket" style={{ position: "absolute", left: 14, right: 14, top: 88, height: 92, borderRadius: 18, backgroundColor: T.grayLight }} /> {/* tokens-ok: bolso frontal 92px da ilustração */}
          <div data-art="stitch" style={{ position: "absolute", left: 30, right: 30, top: 162, height: 0, borderTop: `2px dashed ${T.inkFaint}` }} /> {/* tokens-ok: costura decorativa da pasta */}
        </div>
      </div>
    </div>
  );
}

const PREVIEWS = [
  { label: "Parcelas e vencimentos", Icon: FileText },
  { label: "Saldo e juros correndo", Icon: ChartColumn },
  { label: "Quanto economiza ao quitar", Icon: Gauge },
];

function Thumbnail({ label, mobile }) {
  const bar = (w) => <span data-sk="bar" style={{ display: "block", flex: "none", width: w, height: 10, borderRadius: 999, backgroundColor: T.border }} />; // tokens-ok: barra miniatura 10px (padrão CardsEmptyState)
  if (label === "Parcelas e vencimentos") {
    return (
      <>
        {bar("70%")}
        {mobile ? null : bar("45%")}
        <span style={{ display: "flex", gap: SPACE[6], flex: "none" }}>
          <span data-sk="pill" style={{ width: 54, height: 18, borderRadius: 999, backgroundColor: T.border }} />{/* tokens-ok: pílulas 54×18 e 38×18 */}
          <span data-sk="pill" style={{ width: 38, height: 18, borderRadius: 999, backgroundColor: T.border }} />{/* tokens-ok: pílulas 54×18 e 38×18 */}
        </span>
      </>
    );
  }
  if (label === "Saldo e juros correndo") {
    return (
      <div style={{ display: "flex", alignItems: "flex-end", gap: SPACE[6], height: 46, flex: "none" }}> {/* tokens-ok: miniatura 46 de altura */}
        {COLUMNS.map((h, i) => <span key={i} data-sk="column" style={{ flex: 1, height: h, borderRadius: "4px 4px 2px 2px", backgroundColor: i === 0 ? T.borderHov : T.border }} />)}{/* tokens-ok: colunas da miniatura */}
      </div>
    );
  }
  return (
    <>
      <span data-sk="bar" style={{ display: "block", flex: "none", width: "55%", height: 10, borderRadius: 999, backgroundColor: T.border }} />{/* tokens-ok: barra miniatura 10px */}
      <div data-sk="track" style={{ height: 8, flex: "none", borderRadius: 999, backgroundColor: T.grayLight, overflow: "hidden" }}>{/* tokens-ok: trilho 8px */}
        <div data-sk="fill" style={{ width: "40%", height: 8, backgroundColor: T.borderHov }} />{/* tokens-ok: preenchimento 40% × 8px */}
      </div>
    </>
  );
}

/**
 * Vazio de Dívidas (B2, V2–V5) alinhado ao padrão visual moderno de `CardsEmptyState`:
 * ilustração geométrica central, convite, dois caminhos claros ("Cadastro completo" e "Cadastro rápido"),
 * aviso opcional de recorrências candidatas (`data-spec="V2"`), link das quitadas/arquivadas e as 3 prévias.
 */
export function DebtsEmptyState({ candidates, isMobile = false, closedLabel = null, onQuick, onComplete, onOpenClosed, onSeeCandidates, onDismissCandidates }) {
  const still = reducedMotion();
  const rise = (delay) => (still ? null : { animation: `fincla-debt-rise ${MOTION.duration.d500}ms ${MOTION.ease.easeOut} ${delay}ms both` });
  const gapBlocks = isMobile ? SPACE[14] : SPACE[20];
  const items = candidates?.status === "ready" ? (candidates.data?.items ?? []) : [];
  const notice = recurrenceNotice(items);

  const copy = (
    <div data-part="copy" style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: gapBlocks, ...rise(300) }}>
      <h2 style={{ ...(isMobile ? TYPE.emptyTitleMobile : TYPE.emptyTitle), margin: 0, color: T.ink }}>{EMPTY_TITLE}</h2>
      <p style={{ ...(isMobile ? TYPE.rowText : TYPE.rowTextSheet), margin: 0, marginTop: isMobile ? SPACE[8] : SPACE[10], maxWidth: 480, color: T.inkLight }}>{EMPTY_TEXT}</p>
    </div>
  );

  const ctaNode = (
    <div
      data-part="cta"
      style={isMobile
        ? { width: "100%", marginTop: "auto", paddingTop: gapBlocks, marginBottom: BASE_GAP, display: "flex", flexDirection: "column", gap: SPACE[8], ...rise(380) }
        : { marginTop: SPACE[24], display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[10], ...rise(380) }}
    >
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? SPACE[8] : SPACE[12], width: isMobile ? "100%" : "auto", flexWrap: isMobile ? "nowrap" : "wrap" }}>
        <Btn
          variant="dark" size="cta" full={isMobile} data-spec="V5" onClick={onComplete} className="fincla-empty-cta"
          style={{ padding: `0 ${SPACE[24]}px`, gap: SPACE[8], transition: still ? "none" : `transform ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}, box-shadow ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}` }}
        ><Plus size={18} aria-hidden="true" />Cadastro completo</Btn>
        <Btn
          variant="secondary" size="cta" full={isMobile} data-spec="V4" onClick={onQuick} className="fincla-empty-cta-sec"
          style={{ padding: `0 ${SPACE[24]}px`, gap: SPACE[6] }}
        >Cadastro rápido<ChevronRight size={16} aria-hidden="true" /></Btn>
      </div>
      {isMobile ? null : (
        <span style={{ ...TYPE.support, color: T.inkGhost, maxWidth: 520, textAlign: "center" }}>
          Completo: com contrato, taxa (ou parcela) e simulador · Rápido: só parcela, prazo e vencimento.
        </span>
      )}
    </div>
  );

  const closed = closedLabel ? (
    <div data-part="closed" style={{ marginTop: SPACE[6] }}>
      <button
        type="button"
        data-spec={isMobile ? "L-M10" : "L26"}
        onClick={onOpenClosed}
        style={{ ...TYPE.rowText, minHeight: CONTROL_H.lg, border: "none", background: "transparent", color: T.inkLight, cursor: "pointer" }}
      >{closedLabel}</button>
    </div>
  ) : null;

  const previews = (
    <div data-part="previews" style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))", gap: SPACE[12], width: "100%", maxWidth: 720, marginTop: isMobile ? gapBlocks : SPACE[10], ...rise(460) }}>
      {PREVIEWS.map(({ label, Icon }) => (
        <div key={label} data-preview={label} style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[8] : SPACE[10], boxSizing: "border-box", minWidth: 0, height: isMobile ? undefined : 120, padding: isMobile ? `${SPACE[12]}px ${SPACE[14]}px` : SPACE[16], backgroundColor: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, textAlign: "left" }}> {/* tokens-ok: altura fixa 120px da prévia no desktop */}
          <span style={{ display: "flex", alignItems: "center", gap: SPACE[8], flex: "none" }}>
            <Icon size={18} width={18} height={18} stroke={T.inkMid} aria-hidden="true" />
            <b style={{ ...TYPE.rowName, color: T.ink }}>{label}</b>
          </span>
          <Thumbnail label={label} mobile={isMobile} />
        </div>
      ))}
    </div>
  );

  return (
    <div data-block="empty" data-spec="V3" style={{ display: "flex", flexDirection: "column", alignItems: "center", ...(isMobile ? { flex: "1 0 auto" } : null), padding: isMobile ? `${SPACE[8]}px 0 0` : `${SPACE[24]}px 0 ${SPACE[28]}px`, textAlign: "center" }}>
      <style>{CSS}</style>
      {notice ? (
        <div data-spec="V2" style={{ width: "100%", maxWidth: 720, boxSizing: "border-box", marginBottom: gapBlocks, textAlign: "left", background: T.blueLight, borderRadius: RADIUS.card, padding: isMobile ? CARD_PAD.mobile : CARD_PAD.desktop, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", justifyContent: "space-between", gap: SPACE[12] }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
            <span style={{ ...TYPE.drawerSubtitle, color: T.blueDeep }}>{notice.lead}</span>
            <span style={{ ...TYPE.rowText, color: T.blueDeep }}>
              {notice.ask}
              {isMobile ? null : ` ${[notice.categoryLine, notice.tail].filter(Boolean).join(" ")}`}
            </span>
          </div>
          <div style={{ display: "flex", gap: SPACE[8], flex: "none" }}>
            <Btn variant="outGray" size={isMobile ? "lg" : "md"} full={isMobile} style={{ color: T.blueDeep }} onClick={() => onDismissCandidates(items.map((c) => c.series_id))}>Agora não</Btn>
            <Btn variant="dark" size={isMobile ? "lg" : "md"} full={isMobile} onClick={onSeeCandidates}>{notice.seeLabel}</Btn>
          </div>
        </div>
      ) : null}
      <Illustration isMobile={isMobile} still={still} />
      {copy}
      {isMobile ? (
        <>{previews}{closed}{ctaNode}</>
      ) : (
        <>
          {ctaNode}
          {closed}
          <span data-part="label" style={{ ...TYPE.kpiLabel, color: T.inkGhost, marginTop: GAP_LABEL, ...rise(460) }}>O QUE APARECE AQUI DEPOIS</span>
          {previews}
        </>
      )}
    </div>
  );
}
