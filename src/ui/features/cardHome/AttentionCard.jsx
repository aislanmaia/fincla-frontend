import React from "react";

import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET, PILL_PAD } from "../../tokens";
import { TYPE } from "../../typography";
import { attentionView } from "../cards/model/attention.js";
import { Panel, SectionError } from "./HubTile.jsx";

export const ATTENTION_TITLE = "O que precisa da sua atenção";
/** Frases do bloco (§5, T145). */
export const ATTENTION_EMPTY = "Nada pedindo sua atenção agora.";
export const ATTENTION_PARTIAL = "Alguns avisos não carregaram.";
export const ATTENTION_FAILED = "Não foi possível carregar os avisos.";

/** Etiqueta e cores por nível (TI.18): Urgente vermelho · Atenção âmbar · Em dia verde. */
export const LEVELS = {
  urgent: { label: "Urgente", bg: T.redLight, fg: T.redDeep },
  attention: { label: "Atenção", bg: T.amberLight, fg: T.amberInk },
  ok: { label: "Em dia", bg: T.greenLight, fg: T.greenDeep },
};

export function LevelTag({ level }) {
  const l = LEVELS[level] ?? LEVELS.ok;
  return <span style={{ ...TYPE.stateTag, display: "inline-flex", justifyContent: "center", padding: PILL_PAD, borderRadius: RADIUS.pill, background: l.bg, color: l.fg, whiteSpace: "nowrap" }}>{l.label}</span>;
}

const SENTENCE_MOBILE = { ...TYPE.rowText, color: T.ink, lineHeight: 1.5, minWidth: 0 }; // tokens-ok: frase de até 2 linhas, entrelinha 1.5 (TI.20)
const CHEVRON = { fontSize: 16, color: T.inkFaint }; // tokens-ok: seta "›" da linha do celular (TI.20)

const counts = (alerts) => {
  const n = (level) => alerts.filter((a) => a.level === level).length;
  return `${n("urgent")} urgente${n("urgent") === 1 ? "" : "s"}, ${n("attention")} de atenção, ${n("ok")} em dia`;
};

/** Uma linha de aviso (TI.18 no computador; TI.20 no celular: grade 72/1fr/12, 60 de altura, frase até 2 linhas). */
function AlertLine({ alert, color, isMobile, first }) {
  const grid = isMobile ? `${SIZE.alertTagCol}px minmax(0,1fr) 12px` : `${SIZE.alertTagCol}px ${SIZE.swatchMd}px minmax(0,1fr)`;
  const sentence = (
    <span style={isMobile ? SENTENCE_MOBILE : { ...TYPE.rowText, color: T.ink, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      <b style={{ ...TYPE.rowName }}>{alert.cardName}</b>{" · "}{alert.text}
    </span>
  );
  return (
    <span data-alert={alert.id} style={{ display: "grid", gridTemplateColumns: grid, alignItems: "center", gap: SPACE[10], width: "100%", minHeight: isMobile ? 60 : 30, boxSizing: "border-box", ...(isMobile ? { padding: `${SPACE[10]}px 0`, borderTop: first ? "none" : `1px solid ${T.grayLight}` } : null) }}> {/* tokens-ok: altura mínima da linha de aviso (TI.18 30, TI.20 60) */}
      <LevelTag level={alert.level} />
      {isMobile ? null : <span aria-hidden="true" style={{ width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: color ?? T.categoryNeutral }} />}
      {sentence}
      {isMobile ? <span aria-hidden="true" style={CHEVRON}>›</span> : null}
    </span>
  );
}

/**
 * "O que precisa da sua atenção" (TI.15–TI.20). O card inteiro é um botão que abre a gaveta (a folha, no celular). Mostra 3 avisos
 * (2 no celular), "Ver todos (N)" quando há mais e o rodapé que conta o que ficou escondido. `status`: `loading` (esqueleto de 3
 * linhas, 2 no celular), `error` (todas as fontes falharam), `ready` (com `partial`: as outras fontes listadas + "Alguns avisos não carregaram.").
 * Nunca esconde o bloco por erro e nunca diz "nada pedindo atenção" quando uma fonte falhou.
 */
export function AttentionCard({ status, alerts, partial = false, isMobile = false, colorOf = () => null, onOpen, onRetry }) {
  const view = attentionView(alerts, { isMobile });
  const [hover, setHover] = React.useState(false);
  const title = <b style={{ ...TYPE.cardTitle, color: T.ink, textDecoration: "none" }}>{ATTENTION_TITLE}</b>;
  const padding = isMobile ? `${SPACE[14]}px ${SPACE[16]}px ${SPACE[6]}px` : undefined;
  const shell = { gap: isMobile ? 0 : SPACE[8], ...(isMobile ? { padding } : null) };

  if (status === "loading") {
    return (
      <Panel data-block="attention" aria-label={ATTENTION_TITLE} style={shell}>
        <SkelText sample={ATTENTION_TITLE} style={{ ...TYPE.cardTitle }} />
        {Array.from({ length: isMobile ? 2 : 3 }, (_, i) => <SkelBlock key={i} height={isMobile ? 60 : 30} style={{ marginTop: SPACE[8] }} />)}
      </Panel>
    );
  }
  if (status === "error") {
    return (
      <Panel data-block="attention" aria-label={ATTENTION_TITLE} style={shell}>
        {title}
        <SectionError message={ATTENTION_FAILED} onRetry={onRetry} />
      </Panel>
    );
  }
  const empty = alerts.length === 0;
  return (
    <Panel data-block="attention" aria-label={ATTENTION_TITLE} style={shell}>
      <button
        type="button"
        onClick={onOpen}
        // Hover só de mouse: no toque o "mouseenter" emulado deixaria o fundo preso depois do toque. Pressionado: .82, como `ListRow`.
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
        onPointerLeave={(e) => { setHover(false); e.currentTarget.style.opacity = "1"; }}
        onPointerDown={(e) => { if (!empty) e.currentTarget.style.opacity = "0.82"; }}
        onPointerUp={(e) => { e.currentTarget.style.opacity = "1"; }}
        onPointerCancel={(e) => { e.currentTarget.style.opacity = "1"; }}
        aria-haspopup="dialog"
        aria-label={empty ? ATTENTION_TITLE : `${ATTENTION_TITLE}: ${counts(alerts)}. Abrir lista`}
        disabled={empty}
        style={{ display: "flex", flexDirection: "column", gap: isMobile ? 0 : SPACE[8], padding: 0, border: "none", background: hover && !empty ? T.surfaceHov : "transparent", borderRadius: RADIUS.card, textDecoration: "none", font: "inherit", color: T.ink, textAlign: "left", cursor: empty ? "default" : "pointer", width: "100%", minHeight: TOUCH_TARGET }}
      >
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", width: "100%", paddingBottom: isMobile ? SPACE[8] : 0, minHeight: isMobile ? TOUCH_TARGET - 14 : undefined }}>
          {title}
          {view.seeAllLabel ? <span style={{ ...TYPE.link, color: hover ? T.blueDeep : T.blue, textDecoration: "none", whiteSpace: "nowrap", flex: "none" }}>{view.seeAllLabel}</span> : null}
        </span>
        {empty ? <span style={{ ...TYPE.rowText, color: T.inkLight }}>{ATTENTION_EMPTY}</span> : null}
        {view.shown.map((a, i) => <AlertLine key={a.id} alert={a} color={colorOf(a.cardId)} isMobile={isMobile} first={i === 0} />)}
        {view.footer ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{view.footer}</span> : null}
      </button>
      {partial ? <SectionError message={ATTENTION_PARTIAL} onRetry={onRetry} compact /> : null}
    </Panel>
  );
}
