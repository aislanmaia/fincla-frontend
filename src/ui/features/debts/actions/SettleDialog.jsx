import React, { useEffect, useMemo, useState } from "react";

import { LocaleDatePicker } from "../../../components/LocaleDatePicker.jsx";
import { SegmentedControl } from "../../../components/SegmentedControl.jsx";
import { SkelText } from "../../../components/Skeleton.jsx";
import { APP_UI_LOCALE } from "../../../appLocale.js";
import { RADIUS, SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { settleDebt } from "../../../../api/debts";
import { fmtDate, fmtDayMonth, fmtEstimate, fmtMoney, ordinal } from "../model/debtFormat.js";
import { errorMessage } from "../model/debtMessages.js";
import { usePayoffEstimate } from "../model/hooks/usePayoffEstimate.js";
import { useSettlePreview } from "../model/hooks/useSettlePreview.js";
import { detailMode } from "../detail/debtDetailModel.js";
import { isOverdraft, isRevolving } from "../model/revolvingModel.js";
import { AccountPicker, sourceOf, useAccountsForDebt } from "./AccountPicker.jsx";
import { ActionShell, DialogFooter, ErrorLine, Field, MoneyField, Note, centsOf, debtSubtitle, moneyInputText, moneyWire, useDebtWriter, useIdempotencyKey, moneyBlankPlaceholder } from "./actionsCommon.jsx";

const DISCOUNT = (v, cur, revolving = false) => `O banco deu ${fmtMoney(v, cur)} de desconto sobre ${revolving ? "o saldo" : "o valor emprestado"}.`;

function Row({ label, value, spec }) {
  return <div data-spec={spec} style={{ display: "flex", justifyContent: "space-between", gap: SPACE[8], ...TYPE.rowText, color: T.inkLight }}><span>{label}</span><strong style={{ ...TYPE.drawerSubtitle, color: T.ink }}>{value}</strong></div>;
}

/** B6.3 Quitar (A30–A40): 1ª etapa (valor, data, conta, parcelas em aberto) e 2ª etapa “Confirmar quitação” (E27). */
export function SettleDialog({ debt, organizationId, isMobile, today, notices, onClose, onNavigate }) {
  const cur = debt.currency;
  const key = useIdempotencyKey();
  const writer = useDebtWriter({ organizationId, debt, notices });
  const declared = detailMode(debt) === "declared";
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(today);
  const estimate = usePayoffEstimate({ organizationId, debtId: debt.id, on: date });
  const est = estimate.data ?? null;
  const quote = est?.lender_quote ?? debt.position?.latest_lender_quote ?? null;
  const [valueText, setValueText] = useState(null);
  // Cheque especial: o valor devido na data é exato (E25 `amount`, ou o saldo de hoje do detalhe); nada de “≈” nem de arredondar.
  const overdraft = isOverdraft(debt);
  const revolving = isRevolving(debt); // calculado: o saldo devido na data é exato (E25); declarado: só o saldo informado
  const informed = debt.remaining_total ?? debt.principal_outstanding ?? null;
  const exact = revolving ? (est?.amount ?? (date === today ? debt.revolving?.balance_today : null) ?? null) : overdraft && date === today ? informed : null;
  const text = valueText ?? (quote?.amount ? moneyInputText(quote.amount.amount, cur) : exact ? moneyInputText(exact.amount, cur) : "");
  const [source, setSource] = useState(debt.payment_account?.id ? { kind: "account", accountId: debt.payment_account.id } : null);
  const [choices, setChoices] = useState({});
  const accounts = useAccountsForDebt({ organizationId, currency: cur, date });
  const open = est?.open_installments ?? [];
  const paid = moneyWire(text, cur);
  const src = sourceOf(source, cur, date);
  const allChosen = open.every((o) => choices[o.seq]);
  const body = useMemo(() => (paid && Number(paid) > 0 && src ? { paid_amount: paid, settled_on: date, source: src, open_installments: open.map((o) => ({ seq: o.seq, choice: choices[o.seq] ?? "already_paid" })) } : null), [paid, date, src, open, choices]);
  const preview = useSettlePreview({ organizationId, debtId: debt.id, body, enabled: step === 2 });
  const canContinue = Boolean(paid && Number(paid) > 0 && date && date <= today && src && allChosen && estimate.status === "ready");
  useEffect(() => { setChoices({}); }, [date]);
  // E27 recusou por parcelas abertas diferentes (DEBT_SETTLE_OPEN_INSTALLMENTS_MISMATCH): igual ao E22, refaz o E25 e volta ao passo 1.
  const [stale, setStale] = useState(null);
  const previewCode = preview.status === "error" ? preview.error?.code : null;
  useEffect(() => {
    if (previewCode !== "DEBT_SETTLE_OPEN_INSTALLMENTS_MISMATCH") return;
    setStale(errorMessage({ response: { status: 409, data: { detail: { error: previewCode } } } }, { currency: cur }).text);
    setStep(1);
    estimate.retry?.();
  }, [previewCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    const res = await writer.run({
      refresh: () => { estimate.retry?.(); preview.retry?.(); },
      task: () => settleDebt(organizationId, debt.id, body, { idempotencyKey: key }),
      spec: "A40",
      arrive: "/debts",
      notice: (r) => { const d = r?.split?.principal_discount; return `${debt.name} quitado.${centsOf(d) > 0 ? ` ${DISCOUNT(d, cur, overdraft)}` : ""}`; },
    });
    if (res.ok) { onClose(); onNavigate?.("/debts"); return; }
    if (res.error?.response?.data?.detail?.error === "DEBT_SETTLE_OPEN_INSTALLMENTS_MISMATCH") { setStep(1); estimate.retry(); }
  };

  const hint = (() => {
    if (overdraft && !revolving && exact) return `o saldo que você informou é ${fmtMoney(exact, cur)}`;
    if (revolving && exact) return `o saldo ${date === today ? "de hoje" : `em ${fmtDayMonth(date)}`} é ${fmtMoney(exact, cur)}, com os juros já cobrados e os que correm até a data`;
    if (declared && !quote) return "o valor oficial vem do banco";
    if (quote?.amount && quote.quoted_on) return `valor do banco anotado em ${fmtDayMonth(quote.quoted_on)}${est?.amount ? ` · o Fincla estimava ${fmtEstimate(est.amount, { currency: cur })}` : ""}`;
    if (est?.amount && open.length && est.amount_if_open_paid) return `o Fincla estima ${fmtEstimate(est.amount, { currency: cur })} se a ${ordinal(open[0].number)} entrou no valor, ou ${fmtEstimate(est.amount_if_open_paid, { currency: cur })} se você já pagou a ${ordinal(open[0].number)} · o valor oficial vem do banco`;
    if (est?.amount) return `o Fincla estima ${fmtEstimate(est.amount, { currency: cur })} · o valor oficial vem do banco`;
    return estimate.status === "loading" ? null : "o valor oficial vem do banco";
  })();

  if (step === 2) {
    const split = preview.data?.split;
    const eff = preview.data?.account_effect;
    const discount = centsOf(split?.principal_discount) > 0 ? split.principal_discount : null;
    return (
      <ActionShell title="Confirmar quitação" subtitle={`${debt.name} · ${fmtDate(date)}`} isMobile={isMobile} wide busy={writer.pending} onClose={onClose} dataSpec="A39">
        {preview.status === "error" ? (
          <ErrorLine error={{ text: errorMessage(preview.error?.cause, { currency: cur, calculationStatus: debt.calculation?.status }).text }} />
        ) : !split ? <SkelText sample="Você pagou R$ 50.010,00 e deixou de pagar R$ 17.434,68 de juros." /> : (
          <>
            <span style={{ ...TYPE.cardTitle, color: T.ink }}>
              {split.interest_forgone ? `Você pagou ${fmtMoney(split.paid, cur)} e deixou de pagar ${fmtMoney(split.interest_forgone, cur)} de juros.` : `Você pagou ${fmtMoney(split.paid, cur)}.`}
            </span>
            <Row label={revolving ? "Saldo devido na data" : overdraft ? "Saldo informado" : "Faltava pagar, com os juros"} value={fmtMoney(overdraft ? (split.estimate_at_the_time ?? debt.remaining_total) : debt.remaining_total, cur)} />
            {overdraft ? <Row label="Você pagou" value={fmtMoney(split.paid, cur)} /> : split.interest_forgone ? (
              <>
                <Row label="Abateu a dívida" value={fmtMoney(split.principal, cur)} />
                <Row label="Juros do período · entra como gasto em Financiamentos e dívidas" value={fmtMoney(split.cost, cur)} />
              </>
            ) : <Row label="Você pagou" value={fmtMoney(split.paid, cur)} />}
            <Row label="Saiu de" value={eff?.account?.name ?? eff?.new_account?.name ?? "—"} />
            {overdraft ? null : <Row label={Number.isInteger(debt.installments?.remaining) ? `As ${debt.installments.remaining} parcelas que faltavam` : "As parcelas que faltavam"} value="deixam de ser lançadas" />}
            {overdraft && centsOf(split.cost) > 0 ? <Note data-spec="A39-excess">{`${fmtMoney(split.cost, cur)} além do saldo`}</Note> : null}
            {discount ? <Note data-spec="A39-discount">{DISCOUNT(discount, cur, overdraft)}</Note> : null}
            {overdraft ? null : <Note>{`O desconto de juros nunca vira transação: aparece só aqui e no histórico. No extrato entra uma movimentação “Abatimento de dívida” de ${fmtMoney(split.paid, cur)}.`}</Note>}
          </>
        )}
        <ErrorLine error={writer.error} />
        <DialogFooter keepCancelOnMobile isMobile={isMobile} busy={writer.pending} onCancel={() => setStep(1)} cancelLabel="Voltar" onConfirm={submit} disabled={!split} confirmLabel="Quitar dívida" />
      </ActionShell>
    );
  }
  return (
    <ActionShell title="Quitar dívida" subtitle={debtSubtitle(debt)} isMobile={isMobile} wide busy={writer.pending} onClose={onClose} titleSpec="A30">
      <MoneyField dataSpec={quote ? "A31" : est?.amount_if_open_paid && open.length ? "A33" : "A32"} label="Valor pago" value={text} onChange={setValueText} currency={cur} isMobile={isMobile} placeholder={moneyBlankPlaceholder(cur)} hint={hint} />
      <Field label="Data" dataSpec="A34">
        <LocaleDatePicker value={date} onChange={setDate} max={today} locale={APP_UI_LOCALE} variant={isMobile ? "mobile" : "desktop"} ariaLabel="Data" />
      </Field>
      <div data-spec="A35">
        <AccountPicker accounts={accounts.options} loading={accounts.status === "loading"} value={source} onChange={setSource} currency={cur} isMobile={isMobile} paidOn={date}
          suggestName={debt.product_type === "mortgage" ? "FGTS" : ""} amountText={paid ? fmtMoney({ amount: paid, currency: cur }) : null} label="De onde saiu o dinheiro?" />
      </div>
      {overdraft ? null : <div data-spec="A36" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        <span style={{ ...TYPE.link, color: T.ink }}>{open.length ? `Parcelas lançadas e não pagas · ${open.length}` : "Parcelas lançadas e não pagas"}</span>
        {open.length === 0 ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{debt.next_installment ? `Nenhuma: a ${ordinal(debt.next_installment.number)} só vence em ${fmtDayMonth(debt.next_installment.due_date)}.` : "Nenhuma."}</span> : null}
        {open.map((o) => (
          <div key={o.seq} style={{ display: "flex", flexDirection: "column", gap: SPACE[6], border: `1px solid ${T.border}`, borderRadius: RADIUS.panel, padding: SPACE[12] }}>
            <span style={{ ...TYPE.rowName, color: T.ink }}>{`${ordinal(o.number)} parcela · ${fmtMoney(o.amount, cur)}`}</span>
            <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{`${o.due_date < today ? "venceu" : "vence"} em ${fmtDate(o.due_date)}${o.due_date < today ? " · atrasada" : ""}`}</span>
            <SegmentedControl ariaLabel={`${ordinal(o.number)} parcela`} size={isMobile ? "mobile" : "desktop"} value={choices[o.seq] ?? null} onChange={(v) => setChoices((c) => ({ ...c, [o.seq]: v }))}
              options={[{ value: "already_paid", label: "Já paguei" }, { value: "included_in_payoff", label: "Entrou no valor da quitação" }]} />
          </div>
        ))}
        {open.length ? <Note>O Fincla não escolhe por você. “Já paguei” deixa a parcela paga; “entrou no valor da quitação” manda a parcela para a lixeira, com desfazer.</Note> : null}
      </div>}
      <ErrorLine error={estimate.status === "error" ? { text: errorMessage(estimate.error?.cause, { currency: cur }).text } : writer.error ?? (stale ? { text: stale } : null)} />
      <DialogFooter dataSpec="A38" isMobile={isMobile} busy={false} onCancel={onClose} onConfirm={() => { setStale(null); setStep(2); }} disabled={!canContinue} confirmLabel="Continuar" />
    </ActionShell>
  );
}
