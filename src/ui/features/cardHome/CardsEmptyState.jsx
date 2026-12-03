import React from "react";
import { Plus } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { MOTION, RADIUS, SPACE, T } from "../../tokens";
import { TYPE } from "../../typography";

export const EMPTY_TITLE = "Você ainda não tem cartões";
export const EMPTY_TEXT = "Adicione um cartão para ver suas faturas, o que já está comprometido em parcelas e quanto ainda cabe no limite.";
const ART_SHADOW = "drop-shadow(0 8px 20px rgba(0,0,0,0.12))"; // tokens-ok: sombra da ilustração (TI.95)
const BAR_LONG = { height: 8, borderRadius: 999 }; // tokens-ok: barras cinza da prévia, 8 de altura (TI.100)
const BAR_SHORT = "60%"; // tokens-ok: 2ª barra da prévia a 60% (TI.100)
const PREVIEWS = ["Faturas e vencimentos", "Parcelas futuras", "Quanto cabe no limite"];

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Illustration({ isMobile }) {
  return (
    <svg role="img" aria-label="Carteira com um cartão" width={isMobile ? 180 : 240} height={isMobile ? 136 : 190} viewBox="0 0 240 190" style={{ display: "block", filter: ART_SHADOW }}>
      <defs><linearGradient id="empty-card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={T.darkPurple} /><stop offset="1" stopColor={T.blueBar} /></linearGradient></defs>
      <g transform="rotate(-4 120 70)"><rect x="38" y="14" width="164" height="104" rx="14" fill="url(#empty-card)" /></g>
      <rect x="20" y="70" width="200" height="104" rx="16" fill={T.grayLight} />
      <path d="M20 86 Q120 70 220 86" stroke={T.borderHov} strokeWidth="6" fill="none" />
      <path d="M32 160 H208" stroke={T.inkFaint} strokeWidth="2" strokeDasharray="4 4" />
    </svg>
  );
}

/**
 * Sem nenhum cartão (TI.94–TI.100): título "Cartões", ilustração, "Você ainda não tem cartões", o texto, o CTA "+ Adicionar cartão" e,
 * no computador, "O QUE APARECE AQUI DEPOIS" com as 3 prévias. Só arquivados (T118): a mesma tela e o link dos arquivados (`archivedLabel`).
 * Entrada: ilustração desce e gira, texto e CTA sobem (700/500 ms) e reduzir movimento não anima.
 */
export function CardsEmptyState({ isMobile = false, archivedLabel = null, onAdd, onOpenArchived }) {
  const still = reducedMotion();
  const rise = (delay) => (still ? null : { animation: `fincla-rise ${MOTION.duration.d500}ms ${MOTION.ease.easeOut} ${delay}ms both` });
  return (
    <div data-block="empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[16], padding: isMobile ? `${SPACE[12]}px ${SPACE[16]}px` : `${SPACE[28]}px 0`, textAlign: "center" }}>
      <style>{"@keyframes fincla-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}"}</style>
      <Illustration isMobile={isMobile} />
      <h2 style={{ ...(isMobile ? TYPE.emptyTitleMobile : TYPE.emptyTitle), margin: 0, color: T.ink, ...rise(150) }}>{EMPTY_TITLE}</h2>
      <p style={{ ...(isMobile ? TYPE.rowText : TYPE.rowTextSheet), margin: 0, maxWidth: 460, color: T.inkLight, ...rise(150) }}>{EMPTY_TEXT}</p>
      <div style={{ width: isMobile ? "100%" : undefined, ...rise(250) }}>
        <Btn variant="dark" size="cta" full={isMobile} onClick={onAdd}><Plus size={18} aria-hidden="true" />Adicionar cartão</Btn>
      </div>
      {archivedLabel ? <button type="button" onClick={onOpenArchived} style={{ ...TYPE.rowText, minHeight: 44, border: "none", background: "transparent", color: T.inkLight, cursor: "pointer" }}>{archivedLabel}</button> : null}
      {isMobile ? null : <span style={{ ...TYPE.kpiLabel, color: T.inkGhost, marginTop: SPACE[12] }}>O QUE APARECE AQUI DEPOIS</span>}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: isMobile ? SPACE[8] : SPACE[12], width: isMobile ? "100%" : undefined }}>
        {PREVIEWS.map((label) => (
          <div key={label} data-preview={label} style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[8] : SPACE[10], boxSizing: "border-box", width: isMobile ? "100%" : 232, height: isMobile ? undefined : 120, padding: isMobile ? "12px 14px" : SPACE[16], background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, textAlign: "left" }}> {/* tokens-ok: prévia 232×120 (TI.100) */}
            <b style={{ ...TYPE.rowName, color: T.ink }}>{label}</b>
            <span aria-hidden="true" style={{ ...BAR_LONG, background: T.border }} />
            <span aria-hidden="true" style={{ ...BAR_LONG, width: BAR_SHORT, background: T.borderHov }} />
          </div>
        ))}
      </div>
    </div>
  );
}
