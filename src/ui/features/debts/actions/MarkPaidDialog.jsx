import React, { useMemo, useState } from "react";

import { Select } from "../../../components/primitives.jsx";
import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { SPACE, T } from "../../../tokens";
import { MONEY_SIZES, TYPE } from "../../../typography";
import { payInstallment } from "../../../../api/debts";
import { ABSENT, fmtDate, fmtMoney, ordinal } from "../model/debtFormat.js";
import { ExcessPrepaymentChoice, useExcess } from "./ExcessPrepaymentChoice.jsx";
import { useAccountsForDebt } from "./AccountPicker.jsx";
import { ActionShell, DialogFooter, ErrorLine, Field, MoneyField, Note, centsOf, nextDueAfter, fieldStyle, moneyWire, useDebtWriter, useIdempotencyKey, wireFromCents } from "./actionsCommon.jsx";

/** Em aberto da parcela = `payment − paid_amount` (E6; R-A13). `null` se não for número. */
export function openAmountCents(installment) {
  const pay = centsOf(installment?.payment ?? installment?.amount);
  if (pay == null) return null;
  return pay - (centsOf(installment?.paid_amount) ?? 0);
}

/**
 * B6.7 Marcar parcela como paga (A60–A62) + P18 (A63–A70) quando o valor passa do em aberto. Uma gravação (E16 com
 * `excess_application`), um Desfazer (`undo` = E17).
 */
export function MarkPaidDialog({ debt, installment, organizationId, isMobile, today, notices, onReload, onClose, onOpenAction, schedule = null }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices, onReload });
  const [paidOn, setPaidOn] = useState(today);
  const [accountId, setAccountId] = useState(debt.payment_account?.id ?? "");
  const [other, setOther] = useState(false);
  const [text, setText] = useState("");
  const accounts = useAccountsForDebt({ organizationId, currency: cur, date: paidOn });
  const openCents = openAmountCents(installment);
  const openMoney = openCents == null ? null : { amount: wireFromCents(openCents), currency: cur };
  const typedWire = other ? moneyWire(text, cur) : null;
  const amountCents = other ? (typedWire == null ? null : centsOf(typedWire)) : openCents;
  const excessCents = amountCents != null && openCents != null && amountCents > openCents ? amountCents - openCents : 0;
  const partial = other && amountCents != null && openCents != null && amountCents > 0 && amountCents < openCents;
  const excess = useExcess({ organizationId, debt, installment, excessCents, paidOn, accountId, openAmount: openMoney });
  const accountList = accounts.options.length ? accounts.options : debt.payment_account ? [{ id: debt.payment_account.id, name: debt.payment_account.name }] : [];
  const before = new Date(`${installment.due_date}T00:00:00`) > new Date(`${today}T00:00:00`);
  const context = `${debt.name} · ${ordinal(installment.number)}${debt.installments?.total ? ` de ${debt.installments.total}` : ""} · ${before ? "vence" : "venceu"} em ${fmtDate(installment.due_date)}`;
  const valid = amountCents != null && amountCents > 0 && paidOn && paidOn <= today && accountId && (excessCents === 0 || excess.canSubmit);

  const submit = async (override = null) => {
    const sendCents = override ?? amountCents;
    const body = { amount: wireFromCents(sendCents), paid_on: paidOn, account_id: accountId };
    const extra = override == null && excessCents > 0 ? { excess_application: excess.choice } : {};
    const result = await writer.run({
      refresh: () => excess.preview.retry?.(),
      task: () => payInstallment(organizationId, debt.id, installment.seq, { ...body, ...extra }, { idempotencyKey: key }),
      spec: (r) => (r?.excess?.movement ? "A68" : "A62"),
      notice: (r) => (r?.excess?.movement ? `${ordinal(installment.number)} parcela paga e ${fmtMoney(r.excess.movement.amount, cur)} de pagamento extra registrados.` : `${ordinal(installment.number)} parcela marcada como paga.`),
      ctx: { context: excessCents > 0 ? "markPaidExcess" : undefined, openAmount: openMoney, ...(excessCents > 0 ? { calculationStatus: undefined } : {}) },
    });
    if (result.ok) onClose();
  };
  const onErrorAction = (action) => {
    if (action.kind === "settle") { onClose(); onOpenAction?.("settle"); }
    else if (action.kind === "markInstallmentOnly") { setOther(false); setText(""); }
    else if (action.kind === "simulate") { onClose(); onOpenAction?.("simulate"); }
  };
  const err = writer.error;
  const unavailableExcess = excessCents > 0 && excess.unavailable;
  return (
    <ActionShell title={isMobile ? "Marcar como paga" : "Marcar parcela como paga"} subtitle={context} isMobile={isMobile} busy={writer.pending} onClose={onClose} titleSpec="A60">
      <Field label="Data do pagamento">
        <LocaleDatePicker value={paidOn} onChange={setPaidOn} max={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Data do pagamento" disabled={writer.pending} />
      </Field>
      <Field label="Pago com a conta" hint="já vem a conta da dívida">
        <Select aria-label="Pago com a conta" value={accountId} disabled={writer.pending} style={fieldStyle(isMobile)} onChange={(e) => setAccountId(e.target.value)}>
          {accountId ? null : <option value="">Escolha a conta…</option>}
          {accountList.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      {other ? (
        <>
          <MoneyField dataSpec="A61" label="Valor pago" value={text} onChange={setText} currency={cur} isMobile={isMobile} disabled={writer.pending} />
          {partial ? (
            <Note tone="amber"><strong style={TYPE.rowName}>Fica parcial.</strong><span>{`Faltam ${fmtMoney({ amount: wireFromCents(openCents - amountCents), currency: cur })} desta parcela, que continua devida e aparece como “parcial”.`}</span></Note>
          ) : null}
        </>
      ) : (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[8] }}>
          <span style={{ ...TYPE.link, color: T.ink }}>Valor</span>
          <span style={{ ...MONEY_SIZES.row, color: T.ink }}><strong>{fmtMoney(openMoney, cur)} (parcela inteira)</strong></span>
        </div>
      )}
      {other ? null : <button type="button" onClick={() => setOther(true)} style={{ ...TYPE.link, color: T.blue, background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }}>Paguei outro valor</button>}
      {excessCents > 0 ? <ExcessPrepaymentChoice openMoney={openMoney} onErrorAction={onErrorAction} debt={debt} installment={installment} excessCents={excessCents} excess={excess} isMobile={isMobile} disabled={writer.pending} nextDueDate={nextDueAfter(schedule, paidOn, debt.next_installment?.due_date)} /> : null}
      <span style={{ ...TYPE.rowText, color: T.inkMid }}>O valor sai do saldo da conta escolhida na data informada.</span>
      <ErrorLine error={err} onAction={onErrorAction} />
      <DialogFooter isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={() => submit()} disabled={!valid || unavailableExcess} dataSpec={excessCents > 0 ? "A67" : undefined}
        confirmLabel={excessCents > 0 ? "Marcar como paga e registrar extra" : "Marcar como paga"} />
    </ActionShell>
  );
}

export { ABSENT };
