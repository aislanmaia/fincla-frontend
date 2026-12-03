import React from "react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { SegmentedBar } from "../../components/SegmentedBar.jsx";
import { SPACE, T } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { PAYABLE_EMPTY, payableFailed, payableParts } from "./PayableSummaryCard.jsx";
import { SectionError } from "./HubTile.jsx";

/**
 * Folha do total no celular (TI.12): rótulo "A pagar até 07/12 · 3 faturas", o total por moeda, as faturas depois (N12), a barra dividida
 * com legenda e os dois tiles em 2 colunas (`tiles`, já montados pela tela). Fecha com "Fechar", Esc, fundo ou arrastando, e devolve o
 * foco a quem a abriu (`trapFocus`). A linha TI.11 abre a folha SEMPRE (fora do carregamento): sem fatura a pagar ou com erro o corpo é a frase da SPEC e os tiles mostram o vazio ou "—", como no computador.
 */
export function PayableSummarySheet({ state = "ready", payable, bars, later, failedNames = [], tiles, onPickCard, onRetry, onClose }) {
  return (
    <BottomSheet title="A pagar" ariaLabel="A pagar" native trapFocus onClose={onClose} testIdPrefix="payable-sheet">
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[14], padding: `${SPACE[10]}px ${SPACE[16]}px ${SPACE[24]}px` }}>
        {state === "error" ? <SectionError message={payableFailed(failedNames)} onRetry={onRetry} compact /> : !payable ? <span style={{ ...TYPE.rowText, color: T.inkLight }}>{PAYABLE_EMPTY}</span> : (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
              <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{payable.label}</span>
              <span data-testid="payable-total" style={{ ...MONEY_SIZES.metric, color: T.ink }}>{payable.totalText}</span>
              {(later?.lines ?? []).map((line) => <span key={line} style={{ ...TYPE.rowMeta, color: T.inkLight }}>{line}</span>)}
              {later?.extra ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{later.extra}</span> : null}
            </div>
            <SegmentedBar isMobile legendSize="large" parts={payableParts(bars)} ariaLabel="Divisão por cartão" onPartPress={(key) => onPickCard?.(String(key).split(":")[1])} />
          </>
        )}
        {tiles}
      </div>
    </BottomSheet>
  );
}
