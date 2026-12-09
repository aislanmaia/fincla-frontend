import { useMemo, useState } from "react";
import React from "react";

import { SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { fmtDayMonth, fmtMoney, ordinal } from "../model/debtFormat.js";
import { errorMessage } from "../model/debtMessages.js";
import { usePrepaymentPreview } from "../model/hooks/usePrepaymentPreview.js";
import { detailMode } from "../detail/debtDetailModel.js";
import { Note, wireFromCents } from "./actionsCommon.jsx";
import { PrepaymentOptions } from "./PrepaymentOptions.jsx";

/**
 * P18 (A63–A70): estado do excesso. Prévia por E29 com `installment_seq` + `amount = excesso` (R-A13). `choice` é o que vai
 * em `excess_application`: `reduce_term` | `reduce_payment` | `null` (“não sei”). `raw === undefined` = ainda sem escolha
 * (botão travado, A67). Declarado: só “não sei”, travado (A69). Conta indisponível: A70.
 */
export function useExcess({ organizationId, debt, installment, excessCents, paidOn, accountId }) {
  const [raw, setRaw] = useState(null);
  const declared = detailMode(debt) === "declared";
  const unavailableAlready = detailMode(debt) === "unavailable";
  const body = useMemo(() => (excessCents > 0 && accountId && !declared && !unavailableAlready
    ? { installment_seq: installment.seq, amount: wireFromCents(excessCents), occurred_on: paidOn, source: { kind: "account", account_id: accountId } } : null),
  [excessCents, accountId, declared, unavailableAlready, installment.seq, paidOn]);
  const preview = usePrepaymentPreview({ organizationId, debtId: debt.id, body });
  const rawChoice = declared ? "unknown" : raw;
  const failure = preview.status === "error" ? errorMessage(preview.error?.cause, { currency: debt.currency, context: "markPaidExcess", calculationStatus: debt.calculation?.status }) : null;
  const unavailable = unavailableAlready || preview.error?.code === "DEBT_CALCULATION_UNAVAILABLE";
  return {
    preview, rawChoice, setChoice: setRaw, declared, unavailable,
    choice: rawChoice === "unknown" ? null : rawChoice,
    canSubmit: rawChoice != null,
    error: failure && preview.error?.code !== "PREPAYMENT_EXCEEDS_BALANCE" && !unavailable ? { ...failure, text: "Não foi possível calcular as opções agora.", retry: true } : failure && unavailable ? { text: failure.text } : failure,
  };
}

const SPECS = Object.freeze({ root: "A64", term: undefined, pay: undefined, unknown: "A65", unknownNote: undefined, warnings: "A66", error: "A70" });

/** Caixa do excesso (A63) + pergunta do banco (A64/A65/A69). */
export function ExcessPrepaymentChoice({ debt, installment, excessCents, excess, isMobile, disabled, nextDueDate = null }) {
  const cur = debt.currency;
  const excessText = fmtMoney({ amount: wireFromCents(excessCents), currency: cur });
  const open = fmtMoney(installment.payment ?? installment.amount, cur);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <Note tone="blue" data-spec="A63"><strong style={{ ...TYPE.rowName, color: T.ink }}>{`Você pagou ${excessText} a mais.`}</strong>
        <span>{`A ${ordinal(installment.number)} fica paga (${open}) e os ${excessText} viram pagamento extra, que abate o valor emprestado. Não é gasto.`}</span></Note>
      {excess.declared ? <Note tone="amber" data-spec="A69"><span>Sem a taxa, o Fincla não calcula as opções; fica “a confirmar”.</span></Note> : null}
      {excess.unavailable ? null : (
        <PrepaymentOptions preview={excess.preview.data} status={excess.preview.status} choice={excess.rawChoice} onChoice={excess.setChoice} currency={cur}
          disabled={disabled} locked={excess.declared} specs={SPECS} error={excess.error} onRetry={excess.preview.retry}
nextDueDate={nextDueDate} />
      )}
      {excess.unavailable ? <span style={{ ...TYPE.note, color: T.redDeep }}>Agora o Fincla não consegue calcular o extra desta dívida. Marque só a parcela ({open}) e registre o extra depois.</span> : null}
    </div>
  );
}
