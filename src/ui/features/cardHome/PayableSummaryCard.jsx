import React from "react";

import { SegmentedBar } from "../../components/SegmentedBar.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { BAR_H, SPACE, T } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { Panel, SectionError } from "./HubTile.jsx";

/** Frases do bloco (§5, T141, T144), caractere por caractere como na SPEC. */
export const PAYABLE_EMPTY = "Nenhuma fatura a pagar nos seus cartões.";
export const payableFailed = (names) => `Não foi possível somar as faturas de ${names.join(", ")}.`;

/** Partes da barra "A pagar" (SegmentedBar) a partir das barras por moeda da N13: um trecho por fatura, a data ou "vencida" ao lado. */
export function payableParts(bars) {
  return (bars ?? []).flatMap((bar) =>
    bar.segments.map((s) => ({
      key: `${bar.currency}:${s.cardId}:${s.year}-${s.month}`, // uma chave por FATURA (duas vencidas do mesmo cartão têm a mesma legenda); o cartão fica no 2º trecho
      cardId: s.cardId,
      label: s.name,
      amount: (s.cents / 100).toFixed(2),
      currency: bar.currency,
      color: s.color,
      note: s.caption,
      noteTone: s.caption === "vencida" ? "danger" : "default",
    })),
  );
}

/**
 * Resumo "A pagar" do computador (TI.04–TI.10). Rótulo "A pagar até DD/MM · N faturas" (N11), total por moeda, linhas das
 * faturas posteriores (N12) e a barra dividida com legenda (N13). Um trecho ou item da legenda abre o cartão (`onPickCard`).
 * `state`: `loading` (esqueleto do número e da barra), `error` (o total NÃO aparece: "Não foi possível somar as faturas de {cartão}."),
 * `ready` (com `payable` nulo = "Nenhuma fatura a pagar nos seus cartões.").
 */
export function PayableSummaryCard({ state, payable, bars, later, failedNames = [], onPickCard, onRetry }) {
  const heading = <span id="payable-title" style={{ ...TYPE.rowMeta, color: T.inkLight }}>{payable?.label}</span>;
  let body;
  if (state === "loading") {
    body = (
      <>
        <SkelText sample="A pagar até 07/12 · 3 faturas" style={{ ...TYPE.rowMeta }} />
        <SkelText sample="R$ 3.119,19" style={{ ...MONEY_SIZES.display }} />
        <SkelBlock height={BAR_H.split} radius={999} />
      </>
    );
  } else if (state === "error") {
    body = <SectionError message={payableFailed(failedNames)} onRetry={onRetry} />;
  } else if (!payable) {
    body = <span style={{ ...TYPE.rowText, color: T.inkLight }}>{PAYABLE_EMPTY}</span>;
  } else {
    body = (
      <>
        {heading}
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
          <span style={{ ...MONEY_SIZES.display, color: T.ink }}>{payable.totalText}</span>
          {(later?.lines ?? []).map((line) => <span key={line} style={{ ...TYPE.rowMeta, color: T.inkLight }}>{line}</span>)}
          {later?.extra ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{later.extra}</span> : null}
        </div>
        <SegmentedBar parts={payableParts(bars)} ariaLabel="Divisão por cartão" onPartPress={(key) => onPickCard?.(String(key).split(":")[1])} />
      </>
    );
  }
  return (
    <Panel aria-labelledby={payable && state === "ready" ? "payable-title" : undefined} aria-label={payable && state === "ready" ? undefined : "A pagar"} data-block="payable" style={{ gap: SPACE[10] }}>
      {body}
    </Panel>
  );
}
