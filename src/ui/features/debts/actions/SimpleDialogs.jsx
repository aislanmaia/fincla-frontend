import React, { useState } from "react";

import { Btn, Select } from "../../../components/primitives.jsx";
import { ChoiceChip } from "../../../components/ChoiceChip.jsx";
import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { SegmentedControl } from "../../../components/SegmentedControl.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { archiveDebt, completeDebtTerms, deleteDebt, dismissInstallmentConfirmation, recordObservedBalance, recordPayoffQuote, undoDebtSettlement, updateDebt } from "../../../../api/debts";
import { ConfirmShell } from "../../cardHome/archive/ArchiveCardDialog.jsx";
import { fmtDate, fmtMoney, fmtPercent, ordinal } from "../model/debtFormat.js";
import { isOverdraft } from "../model/revolvingModel.js";
import { INSUFFICIENT_DATA_TEXT, RATE_LIMIT_PCT, RATE_TEXT, overdraftMinDate, readPercent, rateWire } from "../create/createModel.js";
import { errorMessage } from "../model/debtMessages.js";
import { useCategoryTagsData } from "../../tags/useCategoryTagsData.js";
import { useAccountsForDebt } from "./AccountPicker.jsx";
import { ActionShell, DialogFooter, ErrorLine, Field, MoneyField, Note, debtSubtitle, fieldStyle, moneyWire, useDebtWriter, useIdempotencyKey } from "./actionsCommon.jsx";

const body = { ...TYPE.rowText, margin: 0, color: T.inkMid };

function Confirm({ title, isMobile, busy, onClose, children, error, onErrorAction, cancelLabel = "Cancelar", confirmLabel, busyLabel, onConfirm, danger = false }) {
  return (
    <ConfirmShell title={title} isMobile={isMobile} busy={busy} onClose={onClose}>
      {children}
      <ErrorLine error={error} onAction={onErrorAction} />
      <DialogFooter keepCancelOnMobile isMobile={isMobile} busy={busy} onCancel={onClose} cancelLabel={cancelLabel} onConfirm={onConfirm} confirmLabel={confirmLabel} busyLabel={busyLabel} tone={danger ? "red" : "dark"} />
    </ConfirmShell>
  );
}

/** B6.4 Desfazer quitação (A45–A47): parcelas vencidas voltam “a confirmar”, nunca pagas (R-A8). */
export function UndoSettlementDialog({ debt, organizationId, isMobile, notices, onClose }) {
  const cur = debt.currency;
  const writer = useDebtWriter({ organizationId, debt, notices });
  const s = debt.settlement;
  const list = s?.reopens_if_undone?.installments ?? [];
  const run = async () => {
    const r = await writer.run({ task: () => undoDebtSettlement(organizationId, debt.id), notice: "Quitação desfeita.", spec: "A46" });
    if (r.ok) onClose();
  };
  return (
    <Confirm title="Desfazer quitação?" isMobile={isMobile} busy={writer.pending} onClose={onClose} error={writer.error} cancelLabel={isMobile ? "Manter" : "Manter quitada"} confirmLabel="Desfazer quitação" onConfirm={run} danger>
      <span data-spec="A45" style={{ ...TYPE.support, color: T.inkGhost }}>{`${debt.name} · quitada em ${fmtDate(s?.settled_on)}`}</span>
      <p style={body}>{`A dívida volta a ficar ativa e o pagamento de ${fmtMoney(s?.paid, cur)} sai do extrato (fica estornado, com desfazer).`}</p>
      {list.length ? (
        <>
          <p style={body}>{list.length === 1 ? "1 parcela venceu desde a quitação." : `${list.length} parcelas venceram desde a quitação.`}</p>
          <p style={body}>Elas voltam como “a confirmar”, nunca como pagas:</p>
          {list.map((i) => <span key={i.seq} style={{ ...TYPE.rowName, color: T.ink }}>{`${ordinal(i.number)} · ${fmtDate(i.due_date)} · ${fmtMoney(i.amount, cur)}`}</span>)}
        </>
      ) : null}
    </Confirm>
  );
}

/** B6.8 Arquivar (confirma) — volta à Lista. */
export function ArchiveDialog({ debt, organizationId, isMobile, notices, onClose, onNavigate }) {
  const writer = useDebtWriter({ organizationId, debt, notices });
  const run = async () => {
    const r = await writer.run({ task: () => archiveDebt(organizationId, debt.id), notice: `${debt.name} arquivada.`, arrive: "/debts" });
    if (r.ok) { onClose(); onNavigate?.("/debts"); }
  };
  return (
    <Confirm title={`Arquivar ${debt.name}?`} isMobile={isMobile} busy={writer.pending} onClose={onClose} error={writer.error} confirmLabel="Arquivar" busyLabel="Arquivando…" onConfirm={run}>
      <p style={body}>{isOverdraft(debt) ? "A dívida sai da lista e dos totais; o histórico continua. O Fincla para de calcular os juros." : "A dívida sai da lista e dos totais; o histórico continua. As parcelas deixam de ser lançadas."}</p>
    </Confirm>
  );
}

/** B6.8 Excluir (confirma); 409 `DEBT_HAS_LINKED_PAYMENTS` vira o texto + botão “Arquivar”. */
export function DeleteDialog({ debt, organizationId, isMobile, notices, onClose, onNavigate, onOpenAction }) {
  const writer = useDebtWriter({ organizationId, debt, notices });
  const run = async () => {
    const r = await writer.run({ task: () => deleteDebt(organizationId, debt.id), notice: `${debt.name} excluída.`, arrive: "/debts" });
    if (r.ok) { onClose(); onNavigate?.("/debts"); }
  };
  const error = writer.error?.text === errorMessage({ detail: { error: "DEBT_HAS_LINKED_PAYMENTS" } }).text ? { ...writer.error, action: { kind: "archive", label: "Arquivar" } } : writer.error;
  return (
    <Confirm title={`Excluir ${debt.name}?`} isMobile={isMobile} busy={writer.pending} onClose={onClose} error={error} onErrorAction={() => { onClose(); onOpenAction?.("archive"); }} confirmLabel="Excluir" busyLabel="Excluindo…" onConfirm={run} danger>
      <p style={body}>A dívida some da lista e do histórico. Dá para desfazer logo depois.</p>
    </Confirm>
  );
}

const SOURCES_BALANCE = [["bank_app", "App do banco"], ["statement", "Extrato"], ["bill", "Boleto"]];
const SOURCES_QUOTE = [["bank_app", "App do banco"], ["support", "Atendimento"], ["bill", "Boleto"]];

function SourceChips({ options, value, onChange }) {
  return (
    <Field label="De onde veio">
      <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
        {options.map(([v, label]) => <ChoiceChip key={v} label={label} selected={value === v} onClick={() => onChange(value === v ? null : v)} />)}
      </div>
    </Field>
  );
}

/** B6.5 Informar saldo do banco (A50–A51). Nenhum chip → `source` não vai. */
export function ObservedBalanceDialog({ debt, organizationId, isMobile, today, notices, onClose }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices });
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState(null);
  const value = moneyWire(text, cur);
  const run = async () => {
    const payload = { principal_outstanding: value, observed_on: date, ...(source ? { source } : null) };
    const r = await writer.run({ task: () => recordObservedBalance(organizationId, debt.id, payload, { idempotencyKey: key }), notice: `Saldo de ${fmtMoney({ amount: value, currency: cur })} anotado.`, spec: "A51" });
    if (r.ok) onClose();
  };
  return (
    <ActionShell title="Informar saldo do banco" subtitle={debtSubtitle(debt)} isMobile={isMobile} busy={writer.pending} onClose={onClose} dataSpec="A50">
      <MoneyField label="Quanto o banco diz que você deve" value={text} onChange={setText} currency={cur} isMobile={isMobile} hint="No app do banco aparece como “saldo devedor”." />
      <Field label="Em que data"><LocaleDatePicker value={date} onChange={setDate} max={today} {...(isOverdraft(debt) ? { min: overdraftMinDate(today) } : null)} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Em que data" /></Field>
      <SourceChips options={SOURCES_BALANCE} value={source} onChange={setSource} />
      <Note>Não cria transação: é uma anotação, como a conferência de saldo das contas.</Note>
      <ErrorLine error={writer.error} />
      <DialogFooter isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={run} disabled={!value || !date} confirmLabel="Salvar saldo" />
    </ActionShell>
  );
}

/** B6.6 Informar valor para quitar (A55–A56). */
export function PayoffQuoteDialog({ debt, organizationId, isMobile, today, notices, onClose }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices });
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState(null);
  const value = moneyWire(text, cur);
  const run = async () => {
    const payload = { amount: value, quoted_on: date, ...(source ? { source } : null) };
    const r = await writer.run({ task: () => recordPayoffQuote(organizationId, debt.id, payload, { idempotencyKey: key }), notice: "Valor para quitar anotado.", spec: "A56" });
    if (r.ok) onClose();
  };
  return (
    <ActionShell title="Informar valor para quitar" subtitle={debtSubtitle(debt)} isMobile={isMobile} busy={writer.pending} onClose={onClose} dataSpec="A55">
      <MoneyField label="Quanto o banco pediu para quitar" value={text} onChange={setText} currency={cur} isMobile={isMobile} />
      <Field label="Válido em" hint="a data que o banco usou na conta"><LocaleDatePicker value={date} onChange={setDate} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Válido em" /></Field>
      <SourceChips options={SOURCES_QUOTE} value={source} onChange={setSource} />
      <Note>Não muda o que você deve nem cria transação. Serve para acertar o “se quitar hoje”.</Note>
      <ErrorLine error={writer.error} />
      <DialogFooter isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={run} disabled={!value || !date} confirmLabel="Salvar valor" />
    </ActionShell>
  );
}

/** B6.10 Editar dados (A71–A77): só os campos alterados vão no PATCH (R-A14). */
export function EditDebtDialog({ debt, organizationId, isMobile, today, notices, onClose }) {
  // Cheque especial não tem parcela a pagar nem baixa no vencimento: some a conta da parcela e o modo de baixa.
  const overdraft = isOverdraft(debt);
  const writer = useDebtWriter({ organizationId, debt, notices });
  const [name, setName] = useState(debt.name ?? "");
  const [who, setWho] = useState(debt.counterparty_name ?? "");
  const [accountId, setAccountId] = useState(debt.payment_account?.id ?? "");
  const [mode, setMode] = useState(debt.settlement_mode);
  const [notes, setNotes] = useState(debt.notes ?? "");
  const [categoryId, setCategoryId] = useState(debt.category?.id ?? "");
  // A76: o seletor de categoria de despesa que o formulário de transação usa (catálogo `GET /v1/tags/categories`).
  const categories = useCategoryTagsData({ organizationId, transactionType: "expense" });
  const categoryOptions = categories.categories.some((c) => c.id === debt.category?.id) || !debt.category ? categories.categories : [{ id: debt.category.id, labelPt: debt.category.name }, ...categories.categories];
  const accounts = useAccountsForDebt({ organizationId, currency: debt.currency, date: today });
  const list = accounts.options.length ? accounts.options : debt.payment_account ? [debt.payment_account] : [];
  const patch = {};
  if (name.trim() !== (debt.name ?? "")) patch.name = name.trim();
  if ((who.trim() || null) !== (debt.counterparty_name ?? null)) patch.counterparty_name = who.trim() || null;
  if (accountId && accountId !== (debt.payment_account?.id ?? "")) patch.payment_account_id = accountId;
  if (mode !== debt.settlement_mode) patch.settlement_mode = mode;
  if ((notes.trim() || null) !== (debt.notes ?? null)) patch.notes = notes.trim() || null;
  if (categoryId !== (debt.category?.id ?? "")) patch.category_tag_id = categoryId || null;
  const nameOk = name.trim().length >= 1 && name.trim().length <= 120;
  const run = async () => {
    const r = await writer.run({ task: () => updateDebt(organizationId, debt.id, patch), notice: `Dados de ${patch.name ?? debt.name} salvos.`, ctx: { currency: debt.currency } });
    if (r.ok) onClose();
  };
  return (
    <ActionShell title="Editar dados" subtitle={debtSubtitle(debt)} isMobile={isMobile} busy={writer.pending} onClose={onClose} titleSpec="A71">
      <Field label="Nome" dataSpec="A72"><input aria-label="Nome" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} style={fieldStyle(isMobile)} /></Field>
      <Field label="Com quem" hint="banco, financeira ou pessoa" dataSpec="A73"><input aria-label="Com quem" value={who} onChange={(e) => setWho(e.target.value)} style={fieldStyle(isMobile)} /></Field>
      {overdraft ? null : <Field label="De onde sai a parcela" hint="vale para as próximas parcelas" dataSpec="A74">
        <Select aria-label="De onde sai a parcela" value={accountId} style={fieldStyle(isMobile)} onChange={(e) => setAccountId(e.target.value)}>
          {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>}
      {overdraft ? null : <Field label="Quando vencer" dataSpec="A75">
        <SegmentedControl ariaLabel="Quando vencer" size={isMobile ? "mobile" : "desktop"} value={mode} onChange={setMode}
          options={[{ value: "auto", label: "Baixa sozinha" }, { value: "confirm", label: isMobile ? "Confirmo cada uma" : "Confirmo cada pagamento" }]} />
      </Field>}
      <div data-spec="A76" style={{ display: "flex", flexDirection: "column", gap: SPACE[14] }}>
        <Field label="Categoria">
          <Select aria-label="Categoria" value={categoryId} style={fieldStyle(isMobile)} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sem categoria</option>
            {categoryOptions.map((c) => <option key={c.id} value={c.id}>{c.labelPt}</option>)}
          </Select>
        </Field>
        <Field label="Observações · opcional"><textarea aria-label="Observações" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ ...fieldStyle(isMobile), height: "auto", minHeight: SPACE[28] * 3 }} /></Field>
      </div>
      <ErrorLine error={writer.error} />
      <DialogFooter dataSpec="A77" isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={run} disabled={!nameOk || Object.keys(patch).length === 0} confirmLabel="Salvar" />
    </ActionShell>
  );
}



/**
 * “Informe a taxa” do cheque especial declarado (E10 `contract_terms` só com `rate`): saldo e data não mudam. A taxa é a mensal
 * efetiva (o campo é “Juros ao mês (%)”); depois dela a dívida vira calculada e o aviso traz o Desfazer do BE.
 */
export function SetRateDialog({ debt, organizationId, isMobile, notices, onClose }) {
  const writer = useDebtWriter({ organizationId, debt, notices });
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const pct = readPercent(text);
  const invalid = pct == null || pct <= 0 || pct > RATE_LIMIT_PCT;
  const run = async () => {
    setTouched(true);
    if (invalid) return;
    const rate = rateWire({ rateText: text, ratePeriod: "month", rateBasis: "effective" });
    const r = await writer.run({ task: () => completeDebtTerms(organizationId, debt.id, { source: "contract_terms", rate }), notice: (d) => (d?.amortization === "declared" ? `Taxa anotada. ${INSUFFICIENT_DATA_TEXT}` : `Juros de ${fmtPercent(pct / 100, 2)}% ao mês anotados.`), spec: "OD-rate-saved" });
    if (r.ok) onClose();
  };
  return (
    <ActionShell title="Informe a taxa" subtitle={debtSubtitle(debt)} isMobile={isMobile} busy={writer.pending} onClose={onClose} dataSpec="OD-set-rate">
      <Field label="Juros ao mês (%)" hint="Está no contrato ou no app do banco. Ex.: 8 para 8% ao mês.">
        <input aria-label="Juros ao mês (%)" inputMode="decimal" maxLength={6} value={text} placeholder="Ex.: 8" style={fieldStyle(isMobile)}
          onChange={(e) => { setText(e.target.value.replace(/[^\d.,]/g, "")); setTouched(false); }} />
      </Field>
      {touched && invalid ? <ErrorLine error={{ text: RATE_TEXT }} /> : null}
      <Note>O saldo e a data continuam os mesmos. Com a taxa, o Fincla calcula os juros e quanto a dívida cresce sem pagar.</Note>
      <ErrorLine error={writer.error} />
      <DialogFooter isMobile={isMobile} busy={writer.pending} onCancel={onClose} onConfirm={run} disabled={!text.trim()} confirmLabel="Salvar taxa" />
    </ActionShell>
  );
}
