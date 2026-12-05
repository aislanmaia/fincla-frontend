import { Check, Plus, RefreshCw } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { MOTION, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";

export const FILTER_EMPTY = {
  all: {
    title: "Nada comprometido neste cartão",
    text: "Sem parcelas e sem assinaturas cobradas aqui. Quando você comprar parcelado, ou o Fincla encontrar uma cobrança que se repete nas faturas, ela aparece nesta aba.",
    action: "Adicionar assinatura",
  },
  subscriptions: {
    title: "Nenhuma assinatura neste cartão",
    text: "Quando a mesma cobrança aparece em 3 faturas seguidas (como Netflix ou Spotify), o Fincla reconhece sozinho e ela entra aqui, com o valor de cada mês e a próxima cobrança.",
    action: "Adicionar assinatura",
    label: "Assinaturas",
  },
  installments: {
    title: "Nenhuma compra parcelada em andamento",
    text: "Compras parceladas lançadas neste cartão aparecem aqui com a parcela atual, quanto falta e em que fatura termina.",
    action: "Lançar compra parcelada",
    label: "Parcelas",
  },
};

const ART = { w: 240, h: 170 }; // tokens-ok: caixa da ilustração (mesma largura da tela vazia de Cartões)
const ART_MOBILE = { w: 180, h: 128 }; // tokens-ok: ilustração no celular
const CSS = [
  `@keyframes fincla-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}`,
  `@keyframes fincla-pop{from{opacity:0;transform:scale(.6) rotate(-30deg)}to{opacity:1;transform:none}}`,
  `.fincla-empty-cta:hover{opacity:1 !important;transform:translateY(-1px);box-shadow:${T.pop}}`,
  `.fincla-empty-cta:focus-visible{outline:3px solid ${T.blue} !important;outline-offset:3px !important}`,
].join("");

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Assinaturas: um calendário com três faturas em fila marcadas e o selo de repetição (↻). Tudo desenhado com divs e tokens. */
function SubscriptionsArt({ still }) {
  const tile = (i) => (
    <span key={i} data-art="invoice" style={{ width: 40, height: 34, borderRadius: 8, backgroundColor: T.grayLight, display: "inline-flex", alignItems: "center", justifyContent: "center", color: T.green }}> {/* tokens-ok: fatura 40×34 da ilustração */}
      <Check size={16} aria-hidden="true" />
    </span>
  );
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, width: ART.w, height: ART.h, marginLeft: -ART.w / 2, transformOrigin: "top center" }}>
      <div data-art="calendar" style={{ position: "absolute", left: 40, top: 22, width: 160, height: 120, borderRadius: 14, backgroundColor: T.surface, border: `1px solid ${T.border}`, boxShadow: T.pop, overflow: "hidden" }}> {/* tokens-ok: calendário 160×120, raio 14 */}
        <div style={{ height: 28, backgroundImage: `linear-gradient(135deg, ${T.darkPurple} 0%, ${T.blueBar} 100%)` }} /> {/* tokens-ok: faixa do calendário 28 */}
        <div style={{ display: "flex", justifyContent: "center", gap: SPACE[8], marginTop: SPACE[16] }}>{[0, 1, 2].map(tile)}</div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: SPACE[12] }}><span style={{ width: 90, height: 8, borderRadius: 999, backgroundColor: T.border }} /></div> {/* tokens-ok: barra de legenda 90×8 */}
      </div>
      <span data-art="repeat" style={{ position: "absolute", right: 30, top: 6, width: 46, height: 46, borderRadius: 999, backgroundColor: T.ink, color: T.surface, display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: T.pop, ...(still ? null : { animation: `fincla-pop 500ms ${MOTION.ease.easeOut} 350ms both` }) }}> {/* tokens-ok: selo 46 */}
        <RefreshCw size={22} aria-hidden="true" />
      </span>
    </div>
  );
}

/** Parcelas: uma barra dividida em fatias, como "3/10" (3 pagas, 7 por vir). */
function InstallmentsArt({ still }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, width: ART.w, height: ART.h, marginLeft: -ART.w / 2 }}>
      <span data-art="fraction" style={{ position: "absolute", left: 40, top: 34, padding: "4px 12px", borderRadius: 999, backgroundColor: T.ink, color: T.surface, ...TYPE.verdict, ...(still ? null : { animation: `fincla-pop 500ms ${MOTION.ease.easeOut} 350ms both` }) }}>3/10</span> {/* tokens-ok: etiqueta 3/10 da ilustração */}
      <div data-art="bar" style={{ position: "absolute", left: 40, right: 40, top: 76, height: 40, display: "flex", gap: SPACE[4], padding: SPACE[6], boxSizing: "border-box", borderRadius: 14, backgroundColor: T.surface, border: `1px solid ${T.border}`, boxShadow: T.pop }}> {/* tokens-ok: barra 40 de altura */}
        {Array.from({ length: 10 }, (_, i) => <span key={i} data-slice={i < 3 ? "paid" : "todo"} style={{ flex: 1, borderRadius: RADIUS.sm, backgroundColor: i < 3 ? T.blueBar : T.grayLight }} />)}
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 134, height: 0, borderTop: `2px dashed ${T.inkFaint}` }} />
    </div>
  );
}

const ghost = (w, h = 10, tone = T.border) => <span data-sk="bar" style={{ display: "block", flex: "none", width: w, height: h, borderRadius: 999, backgroundColor: tone }} />; // tokens-ok: esqueleto 10 de altura

/** Prévia do que vai aparecer: linhas-fantasma no formato real da lista do filtro (nome · valor · detalhe). */
function Preview({ kind, mobile }) {
  const rows = mobile ? 2 : 3;
  return (
    <div data-part="previews" aria-hidden="true" style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", border: `1px solid ${T.border}`, borderRadius: RADIUS.card, backgroundColor: T.surface, padding: `${SPACE[4]}px ${SPACE[14]}px`, marginTop: mobile ? SPACE[14] : SPACE[10] }}> {/* tokens-ok: caixa das linhas-fantasma 560 */}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} data-ghost-row style={{ display: "flex", alignItems: "center", gap: SPACE[12], padding: `${SPACE[12]}px 0`, borderTop: i ? `1px solid ${T.grayLight}` : "none" }}>
          <span style={{ width: 32, height: 32, borderRadius: 999, backgroundColor: T.grayLight, flex: "none" }} /> {/* tokens-ok: avatar 32 */}
          <span style={{ display: "flex", flexDirection: "column", gap: SPACE[6], flex: 1, minWidth: 0 }}>
            {ghost(i === 1 ? "46%" : "58%")}
            {ghost(kind === "subscriptions" ? "34%" : "42%", 8, T.grayLight)}
          </span>
          {kind === "installments" ? <span style={{ width: 34, height: 18, borderRadius: 999, backgroundColor: T.grayLight, flex: "none" }} /> : null /* tokens-ok: pílula 34×18 da parcela */}
          {ghost(kind === "subscriptions" ? 58 : 64)}
        </div>
      ))}
    </div>
  );
}

/**
 * Filtro de Compromissos sem itens (`Assinaturas · 0`, `Parcelas · 0`), no padrão da tela vazia de Cartões: ilustração própria, título 17/600, texto que ensina
 * como o item aparece, prévia em linhas-fantasma e a ação principal. Cartão arquivado: sem ação principal. Reduzir movimento não anima.
 */
export function CommitmentsFilterEmpty({ kind, archived = false, mobile = false, testId = "commitments-filter-empty", onAction, onSeeAll }) {
  const copy = FILTER_EMPTY[kind];
  const still = reducedMotion();
  const rise = (delay) => (still ? null : { animation: `fincla-rise ${MOTION.duration.d500}ms ${MOTION.ease.easeOut} ${delay}ms both` });
  const box = mobile ? ART_MOBILE : ART;
  const Art = kind === "installments" ? InstallmentsArt : SubscriptionsArt;
  const primary = archived ? null : (
    <Btn variant="dark" size="cta" full={mobile} onClick={onAction} className="fincla-empty-cta" style={{ padding: `0 ${SPACE[28]}px`, gap: SPACE[8], transition: still ? "none" : `transform ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}, box-shadow ${MOTION.duration.d150}ms ${MOTION.ease.easeOut}` }}>
      <Plus size={18} aria-hidden="true" />{copy.action}
    </Btn>
  );
  const link = kind !== "installments" && onSeeAll ? (
    <button type="button" onClick={onSeeAll} style={{ ...TYPE.link, minHeight: 44, padding: 0, color: T.blue, background: "none", border: "none", cursor: "pointer" }}>Ver todas as recorrências</button>
  ) : null;
  return (
    <section data-testid={testId} data-kind={kind} data-block="empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: mobile ? `${SPACE[8]}px 0 ${SPACE[8]}px` : `${SPACE[28]}px 0` }}>
      <style>{CSS}</style>
      <div data-part="illustration" style={{ display: "flex", justifyContent: "center" }}>
        <div role="img" aria-label={kind !== "installments" ? "Calendário com três faturas e o selo de repetição" : "Barra dividida em parcelas"} style={{ position: "relative", width: box.w, height: box.h }}>
          <div style={{ position: "absolute", inset: 0, transform: `scale(${box.h / ART.h})`, transformOrigin: "top center", ...rise(0) }}><Art still={still} /></div>
        </div>
      </div>
      <div data-part="copy" style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: SPACE[20], ...rise(150) }}>
        <h2 style={{ ...TYPE.sheetTitle, margin: 0, color: T.ink }}>{copy.title}</h2>
        <p style={{ ...(mobile ? TYPE.rowText : TYPE.rowTextSheet), margin: 0, marginTop: mobile ? SPACE[8] : SPACE[10], maxWidth: 460, color: T.inkLight }}>{copy.text}</p>
      </div>
      <div data-part="cta" style={{ display: "flex", flexDirection: "column", alignItems: mobile ? "stretch" : "center", width: mobile ? "100%" : undefined, marginTop: SPACE[20], ...rise(230) }}>
        {primary}
        {link}
      </div>
      {mobile ? null : <span data-part="label" style={{ ...TYPE.kpiLabel, color: T.inkGhost, marginTop: SPACE[28], ...rise(300) }}>O QUE APARECE AQUI DEPOIS</span>}
      <div style={{ width: "100%", display: "flex", justifyContent: "center", ...rise(300) }}><Preview kind={kind === "installments" ? "installments" : "subscriptions"} mobile={mobile} /></div>
    </section>
  );
}
