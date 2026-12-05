import React from "react";

import { ON_DARK, PILL_PAD, RADIUS, T } from "../tokens";
import { TYPE } from "../typography";

/** Fundo/texto por situação da fatura (TI.42, LF.04–LF.07, T98): vencida, aberta, fechada, paga e sem compras. */
const TONES = {
  overdue: { bg: T.redLight, fg: T.redDeep },
  open: { bg: T.blueLight, fg: T.blueDeep },
  closed: { bg: T.amberLight, fg: T.amberInk },
  paid: { bg: T.greenLight, fg: T.greenDeep },
  empty: { bg: T.grayLight, fg: T.inkMid },
};
/** Sobre a arte do cartão (TI.27): vencida/fechada/paga em branco com o texto da situação; aberta e sem compras em branco .22. */
const ON_ART = {
  overdue: { bg: T.surface, fg: T.redDeep },
  closed: { bg: T.surface, fg: T.amberInk },
  paid: { bg: T.surface, fg: T.greenDeep },
  open: { bg: ON_DARK.chip, fg: T.surface },
  empty: { bg: ON_DARK.chip, fg: T.surface },
};

/**
 * Etiqueta de situação da fatura (funde H `StatusPill` e CA `InvoiceStatusPill`). O `label` chega pronto (N16: "Vencida
 * há 10 dias", "Aberta · fecha em 3 dias"...); o componente só pinta. `onArt` usa as cores de cima da arte do cartão.
 * Situação desconhecida cai no neutro (`empty`). Sem `label` não desenha nada. (`daysToClose` foi removido:
 * o rótulo chega pronto, N16; divergência com a §2.2 registrada nas decisões do orquestrador.)
 */
export function StatusPill({ status, label, onArt = false }) {
  if (label === undefined || label === null || label === "") return null;
  const table = onArt ? ON_ART : TONES;
  const tone = table[status] ?? table.empty;
  return (
    <span
      data-status={status}
      style={{
        ...TYPE.stateTag,
        display: "inline-block",
        padding: PILL_PAD,
        borderRadius: RADIUS.pill,
        background: tone.bg,
        color: tone.fg,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}
