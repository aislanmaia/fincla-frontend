import React from "react";
import { ChartColumn, FileText, Gauge, Plus } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { MOBILE_PAD_BOTTOM } from "../../layouts/mainScroll.js";
import { MOTION, RADIUS, SPACE, T } from "../../tokens";
import { TYPE } from "../../typography";

export const EMPTY_TITLE = "Você ainda não tem cartões";
export const EMPTY_TEXT = "Adicione um cartão para ver suas faturas, o que já está comprometido em parcelas e quanto ainda cabe no limite.";
/** O CTA do celular fica a 12 da barra: a margem de baixo avança sobre o respiro de baixo do shell. */
const BASE_GAP = SPACE[12] - MOBILE_PAD_BOTTOM;
const GAP_LABEL = 40; // tokens-ok: vão do CTA ao rótulo na prancha (FinalVazio): 18 + 22
const ART = { w: 240, h: 190 }; // tokens-ok: caixa da ilustração (TI.95)
const ART_MOBILE = { w: 180, h: 136 }; // tokens-ok: ilustração no celular (TI.95)
const PREVIEWS = [
  { label: "Faturas e vencimentos", Icon: FileText },
  { label: "Parcelas futuras", Icon: ChartColumn },
  { label: "Quanto cabe no limite", Icon: Gauge },
];
const COLUMNS = ["80%", "80%", "80%", "60%", "35%"]; // tokens-ok: alturas das colunas da miniatura (TI.100)

const CSS = [
  `@keyframes fincla-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}`,
  `@keyframes fincla-card-in{from{opacity:0;transform:translate3d(0,-64px,0) rotate(-9deg)}to{opacity:1;transform:translate3d(0,0,0) rotate(-4deg)}}`,
  `.fincla-empty-cta:hover{opacity:1 !important;transform:translateY(-1px);box-shadow:${T.pop}}`,
  `.fincla-empty-cta:focus-visible{outline:3px solid ${T.blue} !important;outline-offset:3px !important}`,
].join("");

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Illustration({ isMobile, still }) {
  const box = isMobile ? ART_MOBILE : ART;
  const scale = box.h / ART.h;
  return (
    <div data-part="illustration" style={{ display: "flex", justifyContent: "center" }}>
      <div role="img" aria-label="Carteira com um cartão" style={{ position: "relative", width: box.w, height: box.h }}>
        <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, width: ART.w, height: ART.h, marginLeft: -ART.w / 2, transform: `scale(${scale})`, transformOrigin: "top center" }}>
          <div data-art="flap" style={{ position: "absolute", left: 14, right: 14, top: 84, height: 30, borderRadius: "18px 18px 8px 8px", backgroundColor: T.borderHov }} /> {/* tokens-ok: aba da carteira 30 de altura (FinalVazio) */}
          <div data-art="card" style={{ position: "absolute", left: 38, top: 26, width: 164, height: 104, borderRadius: 14, backgroundImage: `linear-gradient(135deg, ${T.darkPurple} 0%, ${T.blueBar} 100%)`, boxShadow: T.pop, transform: "rotate(-4deg)", ...(still ? null : { animation: `fincla-card-in ${MOTION.duration.d700}ms ${MOTION.ease.easeOut} 150ms both` }) }}> {/* tokens-ok: cartão 164×104 raio 14 (TI.95) */}
            <i style={{ position: "absolute", left: 16, top: 18, width: 26, height: 18, borderRadius: 4, background: "rgba(255,255,255,0.65)" }} /> {/* tokens-ok: detalhes do cartão da ilustração: chip 26×18 (FinalVazio) */}
            <b style={{ position: "absolute", left: 16, bottom: 16, width: 70, height: 8, borderRadius: 999, background: "rgba(255,255,255,0.7)" }} /> {/* tokens-ok: detalhes do cartão da ilustração: barra 70×8 (FinalVazio) */}
          </div>
          <div data-art="pocket" style={{ position: "absolute", left: 14, right: 14, top: 84, height: 96, borderRadius: 18, backgroundColor: T.grayLight }} /> {/* tokens-ok: bolso 96 de altura, raio 18 (FinalVazio) */}
          <div data-art="stitch" style={{ position: "absolute", left: 30, right: 30, top: 162, height: 0, borderTop: `2px dashed ${T.inkFaint}` }} />
        </div>
      </div>
    </div>
  );
}

function Thumbnail({ label, mobile }) {
  const bar = (w) => <span data-sk="bar" style={{ display: "block", flex: "none", width: w, height: 10, borderRadius: 999, backgroundColor: T.border }} />; // tokens-ok: esqueleto 10 de altura (TI.100)
  if (label === "Faturas e vencimentos") {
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
  if (label === "Parcelas futuras") {
    return (
      <div style={{ display: "flex", alignItems: "flex-end", gap: SPACE[6], height: 46, flex: "none" }}> {/* tokens-ok: miniatura 46 de altura */}
        {COLUMNS.map((h, i) => <span key={i} data-sk="column" style={{ flex: 1, height: h, borderRadius: "4px 4px 2px 2px", backgroundColor: i === 0 ? T.borderHov : T.border }} />)} {/* tokens-ok: colunas da miniatura: raio 4 4 2 2 (FinalVazio) */}
      </div>
    );
  }
  return (
    <>
      <span data-sk="bar" style={{ display: "block", flex: "none", width: "55%", height: 10, borderRadius: 999, backgroundColor: T.border }} />{/* tokens-ok: esqueleto 10 de altura (TI.100) */}
      <div data-sk="track" style={{ height: 8, flex: "none", borderRadius: 999, backgroundColor: T.grayLight, overflow: "hidden" }}>{/* tokens-ok: trilho 8 */}
        <div data-sk="fill" style={{ width: "40%", height: 8, backgroundColor: T.borderHov }} /> {/* tokens-ok: trilho/preenchimento de 8 de altura, 40% (FinalVazio) */}
      </div>
    </>
  );
}

/**
 * Sem nenhum cartão (TI.94–TI.100, prancha FinalVazio). O título "Cartões" é da tela (CardHomePage); aqui: ilustração, "Você ainda não tem cartões",
 * o texto, o CTA "+ Adicionar cartão" e as 3 prévias. Computador: CTA sob o texto e "O QUE APARECE AQUI DEPOIS" antes das prévias.
 * Celular: sem o rótulo e o CTA no fim da coluna, depois das prévias e do link dos arquivados (nunca cobre nada: sem sticky/fixed; com pouco conteúdo desce até 12 acima da barra). Só arquivados (T118): a mesma tela e o link (`archivedLabel`).
 * Entrada: cartão desce e gira (700 ms, atraso 150), texto/CTA/prévias sobem (500 ms); reduzir movimento não anima.
 */
export function CardsEmptyState({ isMobile = false, archivedLabel = null, onAdd, onOpenArchived }) {
  const still = reducedMotion();
  const rise = (delay) => (still ? null : { animation: `fincla-rise ${MOTION.duration.d500}ms ${MOTION.ease.easeOut} ${delay}ms both` });
  const gapBlocks = isMobile ? SPACE[14] : SPACE[20];

  const copy = (
    <div data-part="copy" style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: gapBlocks, ...rise(300) }}>
      <h2 style={{ ...(isMobile ? TYPE.emptyTitleMobile : TYPE.emptyTitle), margin: 0, color: T.ink }}>{EMPTY_TITLE}</h2>
      <p style={{ ...(isMobile ? TYPE.rowText : TYPE.rowTextSheet), margin: 0, marginTop: isMobile ? SPACE[8] : SPACE[10], maxWidth: 460, color: T.inkLight }}>{EMPTY_TEXT}</p>
    </div>
  );
  const ctaNode = (
    <div data-part="cta" style={isMobile
      ? { width: "100%", marginTop: "auto", paddingTop: gapBlocks, marginBottom: BASE_GAP, ...rise(380) }
      : { marginTop: SPACE[24], ...rise(380) }}>
      <Btn
        variant="dark" size="cta" full={isMobile} onClick={onAdd} className="fincla-empty-cta"
        style={{ padding: `0 ${SPACE[28]}px`, gap: SPACE[8], transition: still ? "none" : `transform ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}, box-shadow ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}` }}
      ><Plus size={18} aria-hidden="true" />Adicionar cartão</Btn>
    </div>
  );
  const archived = archivedLabel ? (
    <div data-part="archived" style={{ marginTop: SPACE[6] }}>
      <button type="button" onClick={onOpenArchived} style={{ ...TYPE.rowText, minHeight: 44, border: "none", background: "transparent", color: T.inkLight, cursor: "pointer" }}>{archivedLabel}</button>
    </div>
  ) : null;
  const previews = (
    <div data-part="previews" style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))", gap: SPACE[12], width: "100%", maxWidth: 720, marginTop: isMobile ? gapBlocks : SPACE[10], ...rise(460) }}> {/* tokens-ok: 3 × 232 + 2 × 12 = 720 */}
      {PREVIEWS.map(({ label, Icon }) => (
        <div key={label} data-preview={label} style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[8] : SPACE[10], boxSizing: "border-box", minWidth: 0, height: isMobile ? undefined : 120, padding: isMobile ? `${SPACE[12]}px ${SPACE[14]}px` : SPACE[16], backgroundColor: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, textAlign: "left" }}> {/* tokens-ok: prévia 232×120 (TI.100) */}
          <span style={{ display: "flex", alignItems: "center", gap: SPACE[8], flex: "none" }}>
            <Icon size={18} width={18} height={18} stroke={T.inkMid} aria-hidden="true" />
            <b data-name style={{ ...TYPE.rowName, color: T.ink }}>{label}</b>
          </span>
          <Thumbnail label={label} mobile={isMobile} />
        </div>
      ))}
    </div>
  );

  return (
    <div data-block="empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", ...(isMobile ? { flex: "1 0 auto" } : null), padding: isMobile ? `${SPACE[8]}px 0 0` : `${SPACE[28]}px 0`, textAlign: "center" }}>
      <style>{CSS}</style>
      <Illustration isMobile={isMobile} still={still} />
      {copy}
      {isMobile ? (
        <>{previews}{archived}{ctaNode}</>
      ) : (
        <>
          {ctaNode}
          {archived}
          <span data-part="label" style={{ ...TYPE.kpiLabel, color: T.inkGhost, marginTop: GAP_LABEL, ...rise(460) }}>O QUE APARECE AQUI DEPOIS</span>
          {previews}
        </>
      )}
    </div>
  );
}
