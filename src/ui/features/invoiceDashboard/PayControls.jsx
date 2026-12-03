import { useState } from "react";

import { T } from "../../tokens";
import { G } from "../../typography";
import { Btn } from "../../components/primitives";
import { LocaleDatePicker } from "../../components/LocaleDatePicker.jsx";
import { APP_UI_LOCALE } from "../../appLocale.js";
import { dayMonth, localYmd } from "./invoiceFormat.js";
import { PAID_OUTSIDE_LABEL, defaultPaidDate } from "../cardHub/paidOutside.js";
import { ClientAccountStrip } from "../clientView/ClientAccountStrip.jsx";
import { PaidOutsideNotice } from "../cardHub/PaidOutsideNotice.jsx";
import { ActionDialogShell } from "../cardDetail/actions/PaidEffectDialog.jsx";
import { useAccountsForPayment } from "../cards/model/hooks/useAccountsForPayment.js";
import { markPaidForm } from "../cards/model/markPaid.js";
import { cardShortName } from "../cards/model/cardLabels.js";
import { fmtCents, monthName } from "../cards/model/format.js";
import { Select } from "../../components/primitives";
import { CONTROL_H, RADIUS, SPACE, TOUCH_TARGET } from "../../tokens";
import { TYPE } from "../../typography";

/**
 * Pagar / desfazer pagamento de UMA fatura. O estado da fatura vive no hook de
 * dados; aqui só a data escolhida. `key` por fatura (no pai) zera a data ao trocar.
 */
export function PayControls({ status, paidDate, mutation, onMarkPaid, onUnmarkPaid, now, stacked = false, overdue = false, dueDate = null }) {
  const today = localYmd(now);
  // Vencida e não paga: quem já pagou por fora marca com a data do vencimento (editável, nunca futura).
  const [date, setDate] = useState(() => (overdue ? defaultPaidDate(dueDate, today) : today));
  const pending = mutation.pending;

  const wrap = {
    display: "flex", flexDirection: "column", gap: 6, alignItems: stacked ? "stretch" : "flex-end",
  };

  const error = mutation.error ? (
    <div role="alert" style={{ ...G, fontSize: 11, color: T.red, textAlign: stacked ? "left" : "right" }}>{mutation.error}</div>
  ) : null;

  if (status === "paid") {
    return (
      <div style={wrap} data-testid="pay-controls">
        <ClientAccountStrip style={{ borderRadius: 8, border: `1px solid ${T.purpleBorder}`, padding: "0 12px", position: "static" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: stacked ? "space-between" : "flex-end" }}>
          <span data-testid="paid-note" style={{ ...G, fontSize: 12, fontWeight: 700, color: T.green }}>
            ✓ Fatura paga{dayMonth(paidDate) ? ` em ${dayMonth(paidDate)}` : ""}
          </span>
          <Btn variant="outGray" small disabled={pending} onClick={onUnmarkPaid} data-testid="unmark-paid">
            {pending ? "Desfazendo…" : "Desfazer pagamento"}
          </Btn>
        </div>
        {error}
      </div>
    );
  }

  return (
    <div style={wrap} data-testid="pay-controls">
        <ClientAccountStrip style={{ borderRadius: 8, border: `1px solid ${T.purpleBorder}`, padding: "0 12px", position: "static" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: stacked ? "space-between" : "flex-end" }}>
        <div style={{ ...G, fontSize: 11, color: T.inkMid, display: "flex", alignItems: "center", gap: 6 }}>
          <span>Paga em</span>
          <div style={{ width: 156, maxWidth: "100%" }}>
            <LocaleDatePicker value={date} onChange={setDate} max={today} disabled={pending}
              locale={APP_UI_LOCALE} variant={stacked ? "mobile" : "desktop"} ariaLabel="Data do pagamento" />
          </div>
        </div>
        <Btn variant="green" small disabled={pending || !date || date > today} onClick={() => onMarkPaid(date)} data-testid="mark-paid">
          {pending ? "Salvando…" : overdue ? `✓ ${PAID_OUTSIDE_LABEL}` : "✓ Marcar como paga"}
        </Btn>
      </div>
      {overdue && <PaidOutsideNotice />}
      {error}
    </div>
  );
}

const fieldStyle = (isMobile) => ({ ...TYPE.input, boxSizing: "border-box", width: "100%", height: isMobile ? CONTROL_H.xl : TOUCH_TARGET, padding: `0 ${isMobile ? SPACE[14] : SPACE[12]}px`, borderRadius: isMobile ? RADIUS.chip : RADIUS.control, border: `1px solid ${T.borderHov}`, background: T.surface, color: T.ink });
const Field = ({ label, children }) => (
  <label style={{ display: "flex", flexDirection: "column", gap: SPACE[6], ...TYPE.chipLabel, color: T.inkMid }}>{label}{children}</label>
);

/**
 * Janela "Marcar como paga" (JN.18 computador, JN.23 celular; N37, D104). Data padrão hoje (nunca depois, T159); "Pago com a conta"
 * só com contas na moeda do cartão e abertas até a data (`useAccountsForPayment`), vem a conta do cartão; "Valor pago" é só leitura.
 * `payment` = `useInvoicePayment(...)` do host (aviso com Desfazer e recarga). Fecha ao dar certo; no erro fica aberta com a mensagem.
 */
export function MarkPaidDialog({ card, invoice, organizationId, isMobile = false, today, payment, onClose }) {
  const [form, setForm] = useState({});
  const paidDate = form.paidDate ?? today;
  const accounts = useAccountsForPayment({ organizationId, card, paidDate });
  const view = markPaidForm({ card, invoice, accounts: accounts.options, today, form, isMobile });
  const name = cardShortName(card);
  const title = isMobile ? "Marcar como paga" : view.title;
  const context = isMobile ? `Fatura de ${monthName(invoice.month)} · ${name} · ${view.valueText}` : view.context;
  const submit = async () => {
    const result = await payment.markPaid({ year: invoice.year, month: invoice.month, paidDate: view.date, accountId: view.accountId });
    if (result?.ok) onClose();
  };
  const error = payment.error ?? view.dateError ?? view.error;
  return (
    <ActionDialogShell title={title} ariaLabel={title} isMobile={isMobile} busy={payment.pending} onClose={onClose}>
      <div style={{ ...TYPE.rowText, color: T.inkMid }}>{context}</div>
      <Field label="Data do pagamento">
        <LocaleDatePicker value={view.date} onChange={(paidDateNext) => setForm((f) => ({ ...f, paidDate: paidDateNext }))} max={today}
          locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Data do pagamento" disabled={payment.pending} />
      </Field>
      <label style={{ display: "flex", flexDirection: "column", gap: SPACE[6], ...TYPE.chipLabel, color: T.inkMid }}>Pago com a conta
        <Select aria-label="Pago com a conta" value={view.accountId ?? ""} disabled={payment.pending} style={fieldStyle(isMobile)}
          onChange={(event) => setForm((f) => ({ ...f, accountId: event.target.value || null }))}>
          {view.accountId == null ? <option value="">Escolha a conta…</option> : null}
          {view.options.map((a) => <option key={a.id} value={a.id}>{a.name ?? "Conta do cartão"}</option>)}
        </Select>
      </label>
      <Field label="Valor pago">
        <input aria-label="Valor pago" readOnly value={view.valueText} style={{ ...fieldStyle(isMobile), background: T.bg }} />
      </Field>
      <div style={{ ...TYPE.note, color: T.inkLight }}>{view.explanation}</div>
      {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{error}</div> : null}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: SPACE[8] }}>
        {isMobile ? null : <Btn variant="secondary" size="lg" onClick={onClose} disabled={payment.pending}>Cancelar</Btn>}
        <Btn variant="dark" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={!view.canSubmit || payment.pending} onClick={submit}>
          {payment.pending ? "Salvando…" : "Marcar como paga"}
        </Btn>
      </div>
    </ActionDialogShell>
  );
}
