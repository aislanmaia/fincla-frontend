import React, { useState } from "react";

import { Btn, Card } from "../../../components/primitives.jsx";
import { SegmentedBar } from "../../../components/SegmentedBar.jsx";
import { SkelBlock, SkelText } from "../../../components/Skeleton.jsx";
import { RADIUS, SIZE, SPACE, T } from "../../../tokens";
import { MONEY_SIZES, TYPE } from "../../../typography";
import { ABSENT, fmtDate, fmtMoney, fmtDayMonth, fmtMonthYear, fmtPercent, fmtRate, isCalculationUnavailable, ordinal } from "../model/debtFormat.js";
import { installmentStatusLabel, installmentStatusTone, paidBeforeGroupText } from "../model/installmentStatus.js";
import { warningText } from "../model/debtMessages.js";
import { ConfirmPendingBanner } from "../shared/ConfirmPendingBanner.jsx";
import { DebtBalanceChart } from "../shared/DebtBalanceChart.jsx";
import {
  collapseRows, completenessItems, contractSentence, detailMode, groupRowText, impliedOfferText, lastInstallmentWarning,
  paidAndRemaining, pendingInstallments, rowCells, settlementNote, summaryRowText, termsFields, zeroesOn,
} from "./debtDetailModel.js";
import { historyItems, reversedLabel } from "./debtHistoryModel.js";

const amber = { background: T.amberLight, color: T.amberInk, borderRadius: RADIUS.panel, padding: `${SPACE[12]}px ${SPACE[16]}px` };
const linkBtn = { ...TYPE.link, color: T.blue, background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left" };
const kpi = { ...TYPE.kpiLabel, color: T.inkLight, margin: 0 };

export function BlockError({ text, onRetry }) {
  return (
    <div role="status" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8], ...TYPE.support, color: T.inkMid }}>
      <span>{text}</span>
      {onRetry ? <Btn variant="outGray" small onClick={onRetry}>Tentar de novo</Btn> : null}
    </div>
  );
}

const num = (m) => Number(m?.amount ?? 0);

// ---------------------------------------------------------------- Resumo

/** Faixa de “a confirmar” (D15/D16) e convite pós-extra (D14), no topo do Resumo. */
export function PendingStrips({ debt, onAction, onOpenParcelas, pending = false, isMobile }) {
  const apps = debt.pending_confirmations?.prepayment_applications ?? [];
  const re = pendingInstallments(debt);
  const lastExtra = debt.position?.last_extra_on ?? null;
  const invite = (debt.events_hint?.invite_balance ?? false) || (lastExtra && (!debt.position?.last_observed || debt.position.last_observed.date < lastExtra));
  return (
    <>
      {apps.map((a) => (
        <div key={a.movement_id} data-spec="D15">
          <div data-spec="A14"><ConfirmPendingBanner kind="prepayment" application={a} currentInstallment={debt.installment_amount} nextDueDate={debt.next_installment?.due_date} currency={debt.currency} pending={pending} onResolve={(choice, application) => onAction?.("confirmApplication", { choice, application })} /></div>
        </div>
      ))}
      {re.count ? (
        <div data-spec="D16"><ConfirmPendingBanner kind="reopened" count={re.count} total={re.total} currency={debt.currency} pending={pending} onResolve={onOpenParcelas} /></div>
      ) : null}
      {invite ? (
        <div data-spec="D14" style={{ background: T.blueLight, borderRadius: RADIUS.panel, padding: `${SPACE[12]}px ${SPACE[16]}px`, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "flex-start" : "center", justifyContent: "space-between", gap: SPACE[10] }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
            <span style={{ ...TYPE.rowName, color: T.ink }}>Confira no app do banco quanto ficou devendo e anote aqui.</span>
            <span style={{ ...TYPE.support, color: T.inkLight }}>O Fincla nunca corrige o saldo sozinho.</span>
          </div>
          <Btn variant="outGray" small onClick={() => onAction?.("observedBalance")}>Informar saldo do banco</Btn>
        </div>
      ) : null}
    </>
  );
}

export function SummaryTab({ debt, schedule, today, isMobile, onAction, onOpenParcelas, pending, onAcceptRate }) {
  const mode = detailMode(debt);
  const cur = debt.currency;
  const sched = schedule;
  const status = sched?.status;
  const split = debt.position?.next_installment_split;
  const next = debt.next_installment;
  const pr = paidAndRemaining(debt);
  const unavailable = mode === "unavailable";
  const offerText = impliedOfferText(debt.implied_rate_offer);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      <PendingStrips debt={debt} onAction={onAction} onOpenParcelas={onOpenParcelas} pending={pending} isMobile={isMobile} />
      {mode === "declared" && debt.terms_completeness ? <DeclaredCard debt={debt} isMobile={isMobile} onAction={onAction} /> : null}
      {offerText ? (
        <div data-spec="D68" style={{ background: T.blueLight, borderRadius: RADIUS.panel, padding: `${SPACE[12]}px ${SPACE[16]}px`, display: "flex", flexDirection: "column", gap: SPACE[6], alignItems: "flex-start" }}>
          <span style={{ ...TYPE.rowName, color: T.ink }}>{offerText}</span>
          <span style={{ ...TYPE.support, color: T.inkLight }}>Taxa estimada pelo Fincla, para calcular os juros de cada parcela e simular. Se o contrato disser outra, use “Completar termos”.</span>
          <Btn variant="blue" small onClick={onAcceptRate}>Usar essa taxa</Btn>
        </div>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "3fr 2fr", gap: SPACE[16], alignItems: "start" }}>
        <Card data-spec="D11" style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h3 style={{ ...(isMobile ? TYPE.cardTitleMobile : TYPE.cardTitle), margin: 0, color: T.ink }}>{isMobile ? "Quanto falta do emprestado" : "Quanto falta do valor emprestado"}</h3>
            {zeroesOn(sched) && !unavailable ? <span style={{ ...TYPE.support, color: T.inkLight }}>{isMobile ? `zera em ${fmtMonthYear(sched.balance_series.at(-1).date).replace(/\/20/, "/")}` : `zera em ${zeroesOn(sched)}`}</span> : null}
          </div>
          {schedule == null ? <SkelBlock height={isMobile ? SIZE.debtChart.hMobile : SIZE.debtChart.h} /> : unavailable || !(sched.balance_series?.length) ? (
            <span style={{ ...TYPE.support, color: T.inkLight }}>Sem a conta refeita, o Fincla não desenha a curva.</span>
          ) : (
            <DebtBalanceChart currency={cur} isMobile={isMobile}
              series={[{ label: "já passou", color: T.blue, points: sched.balance_series, forecastFrom: today }]}
              today={{ date: today, label: `hoje · ${fmtMoney(debt.principal_outstanding, cur)}` }}
              legend={[{ label: "já passou", color: T.blue }, { label: "previsto pelo contrato", color: T.blue, forecast: true }]}
              ariaLabel={`Quanto falta do valor emprestado: hoje ${fmtMoney(debt.principal_outstanding, cur)}, zera em ${zeroesOn(sched)}`} />
          )}
          {status === "unavailable" && !unavailable ? null : null}
        </Card>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
          <Card data-spec={mode === "declared" ? "D65" : "D12"} style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
            <h3 style={kpi}>{next ? `Próxima parcela · ${ordinal(next.number)} · ${fmtDayMonth(next.due_date)}` : "Próxima parcela"}</h3>
            <span style={{ ...MONEY_SIZES.metric, color: T.ink }}>{next ? fmtMoney(next.amount, cur) : ABSENT}</span>
            {split && !unavailable ? (
              <SegmentedBar variant="compact" currency={cur} isMobile={isMobile} height={undefined} ariaLabel="Juros e abatimento da próxima parcela"
                parts={[{ key: "interest", label: "Juros", amount: num(split.interest), color: T.amber }, { key: "principal", label: "Abate a dívida", amount: num(split.principal), color: T.blue }]} />
            ) : (
              <>
                <div aria-hidden="true" style={{ height: SIZE.swatchMd, background: T.grayLight, borderRadius: RADIUS.pill }} />
                <span style={{ ...TYPE.support, color: T.inkLight }}>{mode === "declared" ? "Sem a taxa, a barra fica cinza: o Fincla não chuta a divisão." : ""}</span>
                {mode === "declared" ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Juros {ABSENT} · Abate a dívida {ABSENT}</span> : null}
              </>
            )}
            <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{settlementNote(debt)}</span>
          </Card>
          {mode === "calculated" && pr.sentence ? (
            <Card data-spec="D13" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
              <h3 style={kpi}>Pagas e restantes</h3>
              {isMobile ? <span style={{ ...TYPE.support, color: T.inkLight }}>{pr.sentenceMobile}</span> : (
                <>
                  <SegmentedBar variant="compact" currency={null} ariaLabel="Parcelas pagas e restantes"
                    parts={[{ key: "paid", label: "Pagas", amount: pr.paid, color: T.green, valueText: `${pr.paid} ${pr.paid === 1 ? "parcela" : "parcelas"}${pr.pct != null ? ` · ${pr.pct}%` : ""}` },
                      { key: "rest", label: "Restantes", amount: pr.remaining, color: T.grayLight, valueText: `${pr.remaining} ${pr.remaining === 1 ? "parcela" : "parcelas"}` }]} />
                  <span style={{ ...TYPE.support, color: T.inkLight }}>{pr.sentence}</span>
                </>
              )}
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function DeclaredCard({ debt, isMobile, onAction }) {
  const c = completenessItems(debt);
  if (!c) return null;
  return (
    <Card data-spec="D64" style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ ...TYPE.cardTitle, margin: 0, color: T.ink }}>{isMobile ? "Falta pouco para ver os juros" : "Falta pouco para o Fincla ver os juros"}</h3>
        {isMobile ? null : <span style={{ ...TYPE.support, color: T.inkLight }}>{c.informed} de {c.total} informados</span>}
      </div>
      <span style={{ ...TYPE.support, color: T.inkLight }}>{isMobile ? "Com a taxa e o sistema, o Fincla separa juros de abatimento e libera o simulador." : "Hoje o Fincla sabe a parcela e quantas faltam. Com a taxa e o sistema, ele separa juros de abatimento, estima quanto custa quitar hoje e libera o simulador."}</span>
      {isMobile ? null : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SPACE[6] }}>
          {c.items.map((i) => (
            <li key={i.key} style={{ display: "flex", justifyContent: "space-between", ...TYPE.rowText, color: T.inkLight }}>
              <span>{i.label}{i.value ? ` ${i.value}` : ` ${ABSENT}`}</span>
              <span style={{ ...TYPE.stateTag, color: i.informed ? T.greenDeep : T.inkMid, background: i.informed ? T.greenLight : T.grayLight, padding: `0 ${SPACE[8]}px`, borderRadius: RADIUS.pill }}>{i.informed ? "informado" : "falta"}</span>
            </li>
          ))}
        </ul>
      )}
      <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
        <Btn variant="dark" small onClick={() => onAction?.("completeTerms")}>Completar termos</Btn>
        {isMobile ? null : <Btn variant="outGray" small onClick={() => onAction?.("payoffQuote")}>Anotar valor para quitar</Btn>}
      </div>
      {isMobile ? null : <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Não tem o contrato à mão? Anote só o valor para quitar que o banco passar: com ele e as parcelas, o Fincla descobre a taxa.</span>}
    </Card>
  );
}

// ---------------------------------------------------------------- Parcelas

const COLS = ["Nº", "Vencimento", "Juros", "Abate a dívida", "Tarifas", "Parcela", "Situação", "Valor pago"];
const DECLARED_COLS = ["Nº", "Vencimento", "Juros", "Abate a dívida", "Parcela", "Situação"];

function StatusTag({ row, today, isNext }) {
  const text = installmentStatusLabel(row, { today, isNext });
  const tone = installmentStatusTone(row.status);
  return text ? <span style={{ ...TYPE.stateTag, color: tone.color, background: tone.background, padding: `0 ${SPACE[8]}px`, borderRadius: RADIUS.pill, whiteSpace: "nowrap" }}>{text}</span> : null;
}

export function ParcelasTab({ debt, schedule, today, isMobile, onAction, onOpenTransaction, onRetry, error, mode }) {
  const [expanded, setExpanded] = useState(false);
  if (error) return <BlockError text="Não foi possível carregar as parcelas." onRetry={onRetry} />;
  if (schedule == null) return <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>{Array.from({ length: 6 }, (_, i) => <SkelText key={i} sample="13ª 10/12/2026 R$ 1.873,47 prevista" />)}</div>;
  const declared = mode === "declared";
  const unavailable = mode === "unavailable";
  const cur = debt.currency;
  const warn = lastInstallmentWarning(schedule.warnings);
  const { items } = collapseRows(schedule, { expanded, settledOn: debt.settlement?.settled_on ?? debt.settled_on, mobile: isMobile, lastDiverges: Boolean(warn) });
  const warnText = warn ? warningText(warn, { currency: cur }) : null;
  const sum = summaryRowText(schedule.summary_row, cur);
  const re = pendingInstallments(debt);
  const cols = declared ? DECLARED_COLS : COLS;
  const grid = declared ? "0.6fr 1.2fr 0.8fr 1fr 1fr 1.2fr 24px" : "0.6fr 1.2fr 1fr 1fr 0.8fr 1fr 1.3fr 1fr 24px";
  const settledLine = (it) => `${it.count} quitadas juntas em ${fmtDate(it.settledOn)}`;
  const cell = { ...TYPE.rowText, color: T.ink };
  const money = { ...MONEY_SIZES.row, color: T.ink };
  const cellsOf = (row) => {
    const c = rowCells(row, cur);
    return declared ? [c.number, c.due, ABSENT, ABSENT, c.payment] : [c.number, c.due, c.interest, c.principal, c.fees, c.payment];
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      {re.count ? <div data-spec="D16"><ConfirmPendingBanner kind="reopened" count={re.count} total={re.total} currency={cur} onResolve={() => document.querySelector('[data-status="to_confirm"]')?.scrollIntoView?.()} /></div> : null}
      {warnText ? <div data-spec="D27" style={{ ...TYPE.rowText, ...amber }}>{warnText}</div> : null}
      <div data-spec="D20" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SPACE[8], ...TYPE.rowMeta, color: T.inkGhost }}>
        <span>Situação:</span>
        {["projected", "due", "paid", "partially_paid", "overdue", "paid_before_fincla"].map((s) => <StatusTag key={s} row={{ status: s }} today={today} />)}
        {debt.settlement_mode === "confirm" ? null : <span>· “a pagar” só existe no modo “confirmo cada pagamento”; esta dívida baixa sozinha no vencimento.</span>}
      </div>
      {unavailable ? <span data-spec="D78" style={{ ...TYPE.support, color: T.inkLight }}>Juros, abatimento e saldo ficam “—” até a conta ser refeita.</span> : null}
      {declared && isMobile ? <span style={{ ...TYPE.support, color: T.inkLight }}>Juros e abatimento ficam em “—” até a taxa entrar. <button type="button" style={linkBtn} onClick={() => onAction?.("completeTerms")}>Completar termos ›</button></span> : null}
      {isMobile ? (
        <MobileRows debt={debt} items={items} cur={cur} today={today} sum={sum} declared={declared} onOpenTransaction={onOpenTransaction} onToggle={() => setExpanded((v) => !v)} expanded={expanded} onAction={onAction} />
      ) : (
        <table data-spec={declared ? "D66" : undefined} aria-label={`Parcelas de ${debt.name}`} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr data-spec="D21">{cols.map((c) => <th key={c} scope="col" style={{ ...TYPE.tableHead, color: T.inkLight, textAlign: "left", padding: `${SPACE[8]}px ${SPACE[6]}px` }}>{c}</th>)}<th aria-hidden="true" /></tr></thead>
          <tbody>
            {items.map((it, i) => {
              if (it.kind === "group") {
                const g = groupRowText(it.row);
                return <tr key={`g${i}`} data-spec="D22">{[g.numbers, g.period, ...(declared ? [ABSENT, ABSENT] : [ABSENT, ABSENT, ABSENT]), fmtMoney(it.row.payment, cur), "paga antes do Fincla", ...(declared ? [] : [ABSENT])].map((t, k) => <td key={k} style={k === 5 || k === 4 ? money : cell}>{t}</td>)}<td /></tr>;
              }
              if (it.kind === "settled") return <tr key={`s${i}`}><td colSpan={cols.length + 1} style={{ ...TYPE.support, color: T.inkLight, padding: SPACE[8] }}>{settledLine(it)}</td></tr>;
              if (it.kind === "collapsed") return <tr key={`c${i}`} data-spec="D25"><td colSpan={cols.length + 1} style={{ padding: SPACE[8] }}><button type="button" style={linkBtn} onClick={() => setExpanded(true)}>{it.label}</button></td></tr>;
              const row = it.row;
              const paid = row.status === "paid" || row.status === "partially_paid";
              const tx = row.transactions?.[0];
              const c = cellsOf(row);
              return (
                <tr key={row.seq} data-status={row.status} data-spec={paid ? "D23" : it.isNext ? "D24" : undefined} onClick={paid && tx ? () => onOpenTransaction?.(tx.id) : undefined}
                  style={{ background: it.isNext ? T.blueLight : "transparent", cursor: paid && tx ? "pointer" : "default" }}>
                  {c.map((t, k) => <td key={k} style={k >= 2 ? money : cell}>{unavailable && (k === 2 || k === 3) ? ABSENT : t}</td>)}
                  <td style={cell}><StatusTag row={row} today={today} isNext={it.isNext} /></td>
                  {declared ? null : <td style={money}>{paid && row.paid_amount ? fmtMoney(row.paid_amount, cur) : ABSENT}</td>}
                  <td style={{ ...cell, color: T.inkGhost, whiteSpace: "nowrap" }}>{row.status === "partially_paid" ? <span style={{ display: "inline-flex", gap: SPACE[6] }}><RowActions row={row} isNext={it.isNext} onAction={onAction} />{tx ? "›" : null}</span> : paid && tx ? "›" : <RowActions row={row} isNext={it.isNext} onAction={onAction} />}</td>
                </tr>
              );
            })}
            {sum ? (
              <tr data-spec="D26" style={{ background: T.bg }}>
                <td style={{ ...TYPE.rowName, color: T.ink }}>Faltam</td><td style={{ ...TYPE.rowName, color: T.ink }}>{sum.numbers}</td>
                <td style={{ ...TYPE.rowName, color: T.ink }}>{declared ? ABSENT : sum.interest}</td><td style={{ ...TYPE.rowName, color: T.ink }}>{declared ? ABSENT : sum.principal}</td>
                {declared ? null : <td style={{ ...TYPE.rowName, color: T.ink }}>{sum.fees}</td>}
                <td style={{ ...TYPE.rowName, color: T.ink }}>{sum.payment}</td><td /><td />{declared ? null : <td />}
              </tr>
            ) : null}
          </tbody>
        </table>
      )}
      {expanded ? <button type="button" style={linkBtn} onClick={() => setExpanded(false)}>Mostrar menos</button> : null}
    </div>
  );
}

const MARKABLE = new Set(["due", "overdue", "partially_paid"]);

/** Ações da linha: “a confirmar” → “Já paguei ›” (B6.7) + “Não paguei” (E18, Q10); em aberto → “Marcar como paga”. */
function RowActions({ row, isNext, onAction }) {
  if (row.status === "to_confirm") {
    return (
      <span style={{ display: "inline-flex", gap: SPACE[6] }}>
        <button type="button" style={linkBtn} onClick={(e) => { e.stopPropagation(); onAction?.("markPaid", { installment: row }); }}>Já paguei ›</button>
        <Btn variant="ghost" small onClick={(e) => { e.stopPropagation(); onAction?.("notPaid", { installment: row }); }}>Não paguei</Btn>
      </span>
    );
  }
  if (MARKABLE.has(row.status) || (isNext && row.status === "projected")) {
    return <button type="button" style={linkBtn} onClick={(e) => { e.stopPropagation(); onAction?.("markPaid", { installment: row }); }}>Marcar como paga</button>;
  }
  return null;
}

function MobileRows({ debt, items, cur, today, sum, declared, onOpenTransaction, onToggle, expanded, onAction }) {
  const open = items.filter((i) => i.kind === "row" && !["paid", "partially_paid"].includes(i.row.status));
  const paid = items.filter((i) => i.kind === "row" && ["paid", "partially_paid"].includes(i.row.status)).reverse();
  const group = items.find((i) => i.kind === "group");
  const collapsed = items.find((i) => i.kind === "collapsed");
  const rowCard = (it) => {
    const r = it.row;
    const c = rowCells(r, cur);
    const isPaid = ["paid", "partially_paid"].includes(r.status);
    const tx = r.transactions?.[0];
    // A etiqueta da próxima é só “prevista”; a contagem (“em 5 dias”) vai para a linha de apoio (DetalheCelular 3).
    const nextLabel = it.isNext ? installmentStatusLabel(r, { today, isNext: true }) ?? "" : "";
    const inDays = /^prevista em /.test(nextLabel) ? nextLabel.replace(/^prevista /, "") : "";
    return (
      <div key={r.seq} data-spec={isPaid ? "D23" : "D24"} onClick={isPaid && tx ? () => onOpenTransaction?.(tx.id) : undefined}
        style={{ display: "flex", flexDirection: "column", gap: SPACE[2], padding: `${SPACE[10]}px ${SPACE[14]}px`, borderTop: `1px solid ${T.border}`, background: it.isNext ? T.blueLight : "transparent" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SPACE[8] }}>
          <span style={{ ...TYPE.rowName, color: T.ink }}>{c.number} · {c.due}</span>
          <StatusTag row={r} today={today} isNext={false} />
          <span style={{ ...MONEY_SIZES.row, color: T.ink }}>{c.payment}</span>
          {isPaid && tx ? <span style={{ color: T.inkGhost }}>›</span> : null}
        </div>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{`${declared ? "juros — · abate —" : `juros ${c.interest} · abate ${c.principal}`}${inDays ? ` · ${inDays}` : ""}`}</span>
        {isPaid && r.status !== "partially_paid" ? null : <RowActions row={r} isNext={it.isNext} onAction={onAction} />}
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <section aria-label="Próximas" style={{ border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden", background: T.surface }}>
        <div style={{ display: "flex", justifyContent: "space-between", padding: `${SPACE[12]}px ${SPACE[14]}px`, ...TYPE.cardTitleMobile, color: T.ink }}><span>Próximas</span><span data-spec="D26" style={{ ...TYPE.rowName, color: T.ink }}>{[debt.installments?.remaining, sum?.payment].filter((x) => x != null && x !== "").join(" · ")}</span></div>
        {open.map(rowCard)}
        {collapsed ? <button type="button" onClick={onToggle} style={{ ...linkBtn, padding: SPACE[14] }}>{collapsed.label}</button> : null}
      </section>
      {paid.length || group ? (
        <section aria-label="Pagas" style={{ border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden", background: T.surface }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: `${SPACE[12]}px ${SPACE[14]}px`, ...TYPE.cardTitleMobile, color: T.ink }}><span>Pagas</span><span style={{ ...TYPE.rowName, color: T.ink }}>{debt.installments?.paid ?? paid.length}</span></div>
          {paid.map(rowCard)}
          {group ? <div data-spec="D22" style={{ ...TYPE.rowMeta, color: T.inkGhost, padding: SPACE[14], borderTop: `1px solid ${T.border}` }}>{groupRowText(group.row).numbers} · paga antes do Fincla</div> : null}
        </section>
      ) : null}
      {expanded ? null : null}
    </div>
  );
}

// ---------------------------------------------------------------- Termos e histórico

export function TermsTab({ debt, schedule, events, today, onAction, onOpenTransaction, onRetryEvents, isMobile }) {
  const cur = debt.currency;
  const mode = detailMode(debt);
  const sentence = contractSentence(debt);
  const fields = termsFields(debt);
  const hist = events.status === "ready" ? historyItems(events.items, schedule, debt) : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      <Card style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
        <h3 style={{ ...TYPE.cardTitle, margin: 0, color: T.ink }}>Termos</h3>
        {sentence ? <span data-spec="D50" style={{ ...TYPE.rowText, color: T.inkLight }}>{sentence}</span> : null}
        <div data-spec="D51" style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
          {fields.map((f) => (
            <div key={f.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SPACE[8] }}>
              <span style={{ ...TYPE.rowText, color: T.inkLight }}>{f.label}</span>
              <span style={{ display: "inline-flex", gap: SPACE[8], alignItems: "center", ...TYPE.rowName, color: T.ink }}>
                {f.value}
                {f.badge ? <span style={{ ...TYPE.stateTag, color: T.greenDeep, background: T.greenLight, padding: `0 ${SPACE[8]}px`, borderRadius: RADIUS.pill }}>{f.badge}</span> : null}
              </span>
            </div>
          ))}
        </div>
        {debt.terms?.version > 1 ? <span data-spec="D52" style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Mudanças de condição criam uma nova versão dos termos; a antiga fica aqui, com a data.</span> : null}
        {debt.status === "archived" ? null : <div data-spec="D55"><Btn variant="outGray" small onClick={() => onAction?.("edit")}>Editar dados</Btn></div>}
      </Card>
      <Card style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
        <h3 style={{ ...TYPE.cardTitle, margin: 0, color: T.ink }}>Histórico</h3>
        {events.status === "error" ? <BlockError text="Não foi possível carregar o histórico." onRetry={onRetryEvents} /> : events.status !== "ready" ? <SkelText sample="Dívida cadastrada por Ricardo Mendes" /> : (
          <div data-spec="D53" style={{ display: "flex", flexDirection: "column", gap: SPACE[14] }}>
            {hist.map((h) => (
              <div key={h.key} data-spec={h.reversed ? "D54" : h.undoneSettlement ? "A47" : undefined} style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
                <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{fmtDate(h.date)}</span>
                <span style={{ ...TYPE.rowName, color: h.reversed ? T.inkLight : T.ink, textDecoration: h.reversed ? "line-through" : "none" }}>{h.title}</span>
                {h.detail ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{h.detail}</span> : null}
                {h.reversed ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{reversedLabel(h.reversedOn)}</span> : null}
                {h.transactionId ? <button type="button" style={linkBtn} onClick={() => onOpenTransaction?.(h.transactionId)}>ver transação ›</button> : null}
                {h.undoSettlement && !h.reversed && debt.status === "settled" ? <button type="button" style={linkBtn} onClick={() => onAction?.("undoSettlement")}>Desfazer quitação</button> : null}
                {h.movementId && !h.reversed && mode !== "settled" ? <button type="button" style={linkBtn} onClick={() => onAction?.("undoPrepayment", { movementId: h.movementId })}>Desfazer</button> : null}
              </div>
            ))}
            {events.hasMore ? <Btn variant="outGray" small disabled={events.loadingMore} onClick={events.loadMore}>Ver mais</Btn> : null}
          </div>
        )}
      </Card>
    </div>
  );
}

export { fmtPercent, fmtRate, isCalculationUnavailable, paidBeforeGroupText };
