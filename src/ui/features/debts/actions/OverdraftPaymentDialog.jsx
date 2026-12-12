import React, { useMemo, useState } from "react";

import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { registerPrepayment } from "../../../../api/debts";
import { fmtMoney } from "../model/debtFormat.js";
import { AccountPicker, sourceOf, useAccountsForDebt } from "./AccountPicker.jsx";
import { ActionShell, DialogFooter, ErrorLine, Field, MoneyField, Note, debtSubtitle, moneyWire, useDebtWriter, useIdempotencyKey } from "./actionsCommon.jsx";

/** A divisão “juros primeiro” de `movement.revolving_split` (juros, abatimento e o que fica guardado para a próxima cobrança); sem ela, nada é inventado. */
export function splitSentence(movement, cur) {
  // No cheque especial `cost_amount` é null e `principal_amount` é o valor aplicado (não o abatimento): só `revolving_split` vale.
  const split = movement?.revolving_split;
  if (!split?.interest || !split?.principal) return "";
  const pos = (m) => Number(m?.amount) > 0;
  const interest = pos(split.interest) ? `${fmtMoney(split.interest, cur)} de juros` : null;
  const principal = pos(split.principal) ? `${fmtMoney(split.principal, cur)} abatidos do saldo` : null;
  const kept = pos(split.pending) ? `${fmtMoney(split.pending, cur)} ficam guardados para os juros da próxima cobrança` : null;
  const head = interest && principal ? `${interest} e ${principal}` : interest ? `${interest}; o saldo não diminuiu` : principal;
  const parts = [head, kept].filter(Boolean);
  return parts.length ? ` ${parts.join("; ")}.` : "";
}

/**
 * Pagamento do cheque especial (E19): valor, data e conta. Sem “reduzir prazo ou parcela” (não há parcelas), sem multa e sem
 * prévia: o corpo não leva `application` nem `penalty`. O teto é o saldo devido na data; quando passa, o servidor responde
 * `PREPAYMENT_EXCEEDS_BALANCE{max}` e a mensagem com o valor aparece aqui. O valor sugerido é vazio.
 */
export function OverdraftPaymentDialog({ debt, organizationId, isMobile, today, notices, onClose }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices });
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState(debt.payment_account?.id ? { kind: "account", accountId: debt.payment_account.id } : null);
  const accounts = useAccountsForDebt({ organizationId, currency: cur, date });
  const amount = moneyWire(amountText, cur);
  const src = sourceOf(source, cur, date);
  const valid = useMemo(() => Boolean(amount && Number(amount) > 0 && date && date <= today && src), [amount, date, today, src]);
  const ceiling = date === today ? debt.revolving?.balance_today ?? debt.remaining_total ?? null : null;

  const submit = async () => {
    const res = await writer.run({
      task: () => registerPrepayment(organizationId, debt.id, { amount, occurred_on: date, source: src }, { idempotencyKey: key }),
      ctx: { context: "overdraftPayment" },
      spec: (r) => (r?.account_created ? "A23" : "OD-payment"),
      notice: (r) => (r?.account_created ? `Conta ${r.account_created.name} criada e pagamento registrado.` : `Pagamento de ${fmtMoney({ amount, currency: cur })} registrado.${splitSentence(r?.movement, cur)}`),
    });
    if (res.ok) onClose();
  };
  return (
    <ActionShell title="Pagamento do cheque especial" subtitle={debtSubtitle(debt)} isMobile={isMobile} busy={writer.pending} onClose={onClose} dataSpec="OD-payment-dialog">
      <MoneyField label="Valor" value={amountText} onChange={setAmountText} currency={cur} isMobile={isMobile} disabled={writer.pending} hint={ceiling ? `Até ${fmtMoney(ceiling, cur)}, o saldo de hoje.` : null} />
      <Field label="Data">
        <LocaleDatePicker value={date} onChange={setDate} max={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Data" disabled={writer.pending} />
      </Field>
      <AccountPicker accounts={accounts.options} loading={accounts.status === "loading"} value={source} onChange={setSource} currency={cur} isMobile={isMobile} paidOn={date}
        suggestName="" amountText={amount ? fmtMoney({ amount, currency: cur }) : null} label="De onde saiu o dinheiro" />
      <Note>Os juros já cobrados são pagos primeiro e o resto abate o saldo. Os juros que ainda vão ser cobrados ficam guardados para a próxima cobrança.</Note>
      <ErrorLine error={writer.error} />
      <DialogFooter isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={submit} disabled={!valid} confirmLabel="Registrar pagamento" />
    </ActionShell>
  );
}
