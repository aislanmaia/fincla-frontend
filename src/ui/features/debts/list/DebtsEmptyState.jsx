import React from "react";

import { Btn, Card } from "../../../components/primitives.jsx";
import { CARD_PAD, CONTROL_H, RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { recurrenceNotice } from "./listModel.js";

function Path({ title, body, cta, onPress, isMobile, dataSpec }) {
  const [hover, setHover] = React.useState(false);
  if (isMobile) {
    return (
      <button type="button" data-spec={dataSpec} onClick={onPress} style={{ display: "flex", flexDirection: "column", gap: SPACE[2], width: "100%", textAlign: "left", background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.panel, padding: `${SPACE[12]}px ${SPACE[14]}px`, cursor: "pointer", minHeight: CONTROL_H.lg }}>
        <span style={{ ...TYPE.cardTitleMobile, color: T.ink }}>{`${title} ›`}</span>
        <span style={{ ...TYPE.support, color: T.inkGhost }}>{body}</span>
      </button>
    );
  }
  return (
    <button type="button" data-spec={dataSpec} onClick={onPress} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[8], alignItems: "flex-start", textAlign: "left", background: T.surface, border: `1px solid ${hover ? T.borderHov : T.border}`, borderRadius: RADIUS.panel, padding: CARD_PAD.desktop, cursor: "pointer", flex: 1, minWidth: 0 }}>
      <span style={{ ...TYPE.cardTitle, color: T.ink }}>{title}</span>
      <span style={{ ...TYPE.support, color: T.inkLight }}>{body}</span>
      <span style={{ ...TYPE.rowName, color: T.blue }}>{cta}</span>
    </button>
  );
}

/**
 * Vazio (B2, V1–V7): aviso de recorrências que parecem parcelas (só com candidatas), convite e os dois caminhos de cadastro.
 * Sem “Simular empréstimo novo” (A1 Fora). O título e o bloco Cartões vêm de quem chama (V1, V7).
 */
export function DebtsEmptyState({ candidates, isMobile, onQuick, onComplete, onSeeCandidates, onDismissCandidates }) {
  const items = candidates?.status === "ready" ? (candidates.data?.items ?? []) : [];
  const notice = recurrenceNotice(items);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      {notice ? (
        <div data-spec="V2" style={{ background: T.blueLight, borderRadius: RADIUS.panel, padding: isMobile ? CARD_PAD.mobile : CARD_PAD.desktop, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", justifyContent: "space-between", gap: SPACE[12] }}>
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
      <Card data-spec="V3" style={{ padding: isMobile ? CARD_PAD.mainMobile : CARD_PAD.main, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[12] }}>
        <h2 style={{ ...(isMobile ? TYPE.emptyTitleMobile : TYPE.emptyTitle), margin: 0, color: T.ink }}>Cadastre sua primeira dívida</h2>
        {isMobile ? null : (
          <p style={{ ...TYPE.rowTextSheet, margin: 0, color: T.inkLight }}>
            Financiamento, empréstimo, consignado, cheque especial ou dinheiro que alguém te emprestou. Você só digita os números; nenhum documento é pedido.
          </p>
        )}
        <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: SPACE[12] }}>
          <Path dataSpec="V4" isMobile={isMobile} onPress={onQuick} title="Cadastro rápido" cta="Começar ›"
            body={isMobile ? "parcela, quantas faltam e o vencimento" : "Parcela, quantas faltam e o próximo vencimento. Serve quando você não sabe a taxa."} />
          <Path dataSpec="V5" isMobile={isMobile} onPress={onComplete} title="Cadastro completo" cta="Começar ›"
            body={isMobile ? "valor, taxa e sistema: o Fincla calcula os juros" : "Valor, taxa e sistema (Price ou SAC). O Fincla calcula os juros, o “se quitar hoje” e simula."} />
        </div>
      </Card>
    </div>
  );
}
