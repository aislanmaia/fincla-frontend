import React, { useMemo, useState } from "react";

import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { registerPrepayment } from "../../../../api/debts";
import { fmtDate, fmtMoney, fmtMonthYear, ordinal } from "../model/debtFormat.js";
import { usePrepaymentPreview } from "../model/hooks/usePrepaymentPreview.js";
import { errorMessage } from "../model/debtMessages.js";
import { detailMode } from "../detail/debtDetailModel.js";
import { AccountPicker, sourceOf, useAccountsForDebt } from "./AccountPicker.jsx";
import { PrepaymentOptions } from "./PrepaymentOptions.jsx";
import { ActionShell, DialogFooter, ErrorLine, Field, MoneyField, Note, debtSubtitle, moneyWire, nextDueAfter, useDebtWriter, useIdempotencyKey, moneyBlankPlaceholder } from "./actionsCommon.jsx";

/**
 * B6.1 Pagamento extra (A1–A14) com B6.2 De onde saiu (A20–A23) na mesma janela. `initial` = `{ amount, application }`
 * vindos do Simular (“Aplicar esta amortização”, data = hoje).
 */
export function PrepaymentDialog({ debt, schedule, initial = null, organizationId, isMobile, today, notices, onReload, onClose, onOpenAction }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices, onReload });
  const declared = detailMode(debt) === "declared";
  const [amountText, setAmountText] = useState(initial?.amount ?? "");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState(debt.payment_account?.id ? { kind: "account", accountId: debt.payment_account.id } : null);
  const [choice, setChoice] = useState(declared ? "unknown" : initial?.application ?? null);
  const [penaltyText, setPenaltyText] = useState("");
  const accounts = useAccountsForDebt({ organizationId, currency: cur, date });
  const amount = moneyWire(amountText, cur);
  const penalty = penaltyText.trim() === "" ? null : moneyWire(penaltyText, cur);
  const src = sourceOf(source, cur, date);
  const body = useMemo(() => (amount && Number(amount) > 0 && !declared ? { amount, occurred_on: date, source: src ?? { kind: "none" } } : null), [amount, date, declared, src]);
  const preview = usePrepaymentPreview({ organizationId, debtId: debt.id, body });
  const dueToday = (schedule?.rows ?? []).find((r) => r.kind !== "paid_before_group" && r.due_date === date);
  // A5: a contagem "sem o extra" vem da MESMA resposta (E29) que as opções: o lado "como hoje" (parcela menor, mesmo fim)
  // tem o mesmo número de parcelas e o mesmo fim da dívida sem o extra. Nunca de E2 (`installments.remaining`).
  const asIs = preview.data?.options?.reduce_payment;
  const baseline = !declared && body && asIs ? `Sem o extra: ${asIs.remaining_after} parcelas de ${fmtMoney(debt.installment_amount, cur)} até ${fmtMonthYear(asIs.payoff_date)} e ${fmtMoney(debt.future_interest, cur)} de juros pela frente.` : null;
  const valid = Boolean(amount && Number(amount) > 0 && date && date <= today && src && choice != null && (penaltyText.trim() === "" || penalty != null));
  const previewFail = preview.status === "error" ? errorMessage(preview.error?.cause, { currency: cur, calculationStatus: debt.calculation?.status }) : null;
  const previewError = previewFail && preview.error?.code === "PREPAYMENT_EXCEEDS_BALANCE" ? previewFail : previewFail ? { text: "Não foi possível calcular as opções agora.", retry: true } : null;

  const submit = async () => {
    const res = await writer.run({
      refresh: () => preview.retry?.(),
      task: () => registerPrepayment(organizationId, debt.id, { amount, occurred_on: date, application: choice === "unknown" ? null : choice, penalty, source: src }, { idempotencyKey: key }),
      spec: (r) => (r?.account_created ? "A23" : "A13"),
      notice: (r) => (r?.account_created ? `Conta ${r.account_created.name} criada e pagamento extra registrado.` : `Pagamento extra de ${fmtMoney({ amount, currency: cur })} registrado.`),
    });
    if (res.ok) onClose();
  };
  const onErrorAction = (a) => {
    if (a.kind === "settle") { onClose(); onOpenAction?.("settle"); }
    if (a.kind === "simulate") { onClose(); onOpenAction?.("goSimulate", { amount: amountText }); }
  };
  return (
    <ActionShell title="Pagamento extra" subtitle={debtSubtitle(debt)} isMobile={isMobile} wide busy={writer.pending} onClose={onClose} titleSpec="A1">
      <MoneyField dataSpec="A2" label="Valor" value={amountText} onChange={setAmountText} currency={cur} isMobile={isMobile} disabled={writer.pending} />
      <Field dataSpec="A3" label="Data" hint={dueToday ? `junto com a ${ordinal(dueToday.number)} parcela` : null}>
        <LocaleDatePicker value={date} onChange={setDate} max={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Data" disabled={writer.pending} />
      </Field>
      <div data-spec="A4">
      <AccountPicker accounts={accounts.options} loading={accounts.status === "loading"} value={source} onChange={setSource} currency={cur} isMobile={isMobile} paidOn={date}
        suggestName={debt.product_type === "mortgage" ? "FGTS" : ""} amountText={amount ? fmtMoney({ amount, currency: cur }) : null} label="De onde saiu o dinheiro" />
      </div>
      {declared ? (
        <Note data-spec="A5">Sem a taxa, o Fincla não calcula o efeito do extra. Ele fica registrado e o que falta pagar vem do banco: anote o saldo depois.</Note>
      ) : (
        <PrepaymentOptions preview={preview.data} status={body ? preview.status : "idle"} choice={choice} onChoice={setChoice} currency={cur} baseline={baseline} error={previewError} onRetry={preview.retry}
          nextDueDate={nextDueAfter(schedule, date, debt.next_installment?.due_date)} />
      )}
      <MoneyField dataSpec="A10" label="Multa ou tarifa cobrada" ariaLabel="Multa ou tarifa cobrada" value={penaltyText} onChange={setPenaltyText} currency={cur} isMobile={isMobile} disabled={writer.pending} placeholder={moneyBlankPlaceholder(cur)} hint="opcional · em branco = não informada, nunca zero" />
      <Note data-spec="A11">Não é gasto: aparece no extrato como “Abatimento de dívida”, fora do “Gastou”.</Note>
      <ErrorLine error={writer.error} onAction={onErrorAction} />
      <DialogFooter dataSpec="A12" isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={submit} disabled={!valid} confirmLabel="Registrar pagamento extra" />
    </ActionShell>
  );
}


