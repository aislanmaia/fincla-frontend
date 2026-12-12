import React from "react";

import { InfoTip, Card } from "../../../components/primitives.jsx";
import { SegmentedBar } from "../../../components/SegmentedBar.jsx";
import { SkelBlock, SkelText } from "../../../components/Skeleton.jsx";
import { BAR_H, CARD_PAD, PILL_PAD, RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../../typography.js";
import { DEBT_FAMILY_COLOR } from "../model/debtFamilies.js";
import { ABSENT, fmtMoney, fmtMonthName } from "../model/debtFormat.js";
import { aggregateText, currencyBreakdown, excludedWarning, familyBarParts, interestSupportText, isUnconverted, monthCountParts, revolvingInterestNote } from "./listModel.js";

const INFO_TIP = "Total a pagar de todas as dívidas ativas, com os juros das parcelas que faltam, mais o que falta pagar nos cartões.";
const NO_QUOTE = "Sem cotação do dólar hoje, o Fincla não soma as duas moedas.";
const strong = (text, color = T.ink) => <span style={{ ...TYPE.supportStrong, color }}>{text}</span>;
const linkButton = (label, onClick, color = T.blue) => (
  <button type="button" onClick={onClick} style={{ ...TYPE.link, color, border: 0, background: "transparent", padding: 0, cursor: "pointer" }}>{label}</button>
);

function Label({ children, mobile, tip }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6], ...(mobile ? TYPE.kpiLabelMobile : TYPE.kpiLabel), color: T.inkLight }}>
      {children}
      {tip ? <span data-spec="L8" style={{ display: "inline-flex" }}><InfoTip text={tip} /></span> : null}
    </span>
  );
}

/** Cartão “Quanto você deve” (L4–L8, L-M2, L-M3, L45, L46). */
function OwedCard({ data, state, isMobile, onRetryCards }) {
  const totals = data?.totals;
  const cards = data?.card_commitments;
  const owed = totals?.owed_total;
  const unconverted = isUnconverted(owed);
  const cardsFailed = cards?.status === "error";
  const value = state === "ready" && !cardsFailed ? aggregateText(owed) : ABSENT;
  const debtsText = aggregateText(totals?.remaining_total);
  const cardsText = cards?.status === "ok" ? aggregateText(cards.total) : null;
  const parts = state === "ready" ? familyBarParts(data.groups ?? [], cards, (f) => DEBT_FAMILY_COLOR[f] ?? T.inkGhost) : [];
  const breakdown = state === "ready" ? currencyBreakdown(owed) : null;
  return (
    <Card data-spec={isMobile ? "L-M2" : "L4"} style={{ padding: isMobile ? CARD_PAD.mobile : CARD_PAD.desktop, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, ...(isMobile ? null : { height: "100%", boxSizing: "border-box" }) }}>
      <Label mobile={isMobile} tip={INFO_TIP}>Quanto você deve</Label>
      {state === "loading" ? <SkelBlock height={MONEY_SIZES.display.fontSize} width="60%" /> : <span data-spec="L5" style={{ ...MONEY_SIZES.display, color: T.ink }}>{value}</span>}
      {state === "loading" ? <SkelText sample="Dívidas R$ 359.823,88 · Cartões R$ 6.960,00" style={{ ...TYPE.support }} /> : (
        <>
          {unconverted ? (
            <div data-spec="L45" style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
              <span style={{ ...TYPE.support, color: T.inkLight }}>{breakdown}</span>
              <span style={{ ...TYPE.support, color: T.inkLight }}>{NO_QUOTE}</span>
            </div>
          ) : null}
          {!unconverted && state === "ready" ? (
            <span data-spec="L6" style={{ ...TYPE.support, color: T.inkLight }}>
              {"Dívidas "}{strong(debtsText)}
              {cardsText ? <>{" · Cartões "}{strong(cardsText)}</> : null}
              {cardsFailed ? <>{" · Cartões — não carregou · "}{linkButton("tentar de novo", onRetryCards)}</> : null}
              {isMobile ? null : " · total a pagar, com juros"}
            </span>
          ) : null}
          {state === "error" ? null : (
            <div data-spec={isMobile ? "L-M3" : "L7"}>
              <SegmentedBar parts={parts} height={BAR_H.split} isMobile={isMobile} ariaLabel="Quanto você deve por tipo" />
            </div>
          )}
        </>
      )}
    </Card>
  );
}

/** Cartão “Parcelas deste mês” (L9–L12, L42, L-M4). */
function MonthCard({ data, state, isMobile, today }) {
  const totals = data?.totals;
  const month = fmtMonthName(today);
  const counts = state === "ready" ? monthCountParts(totals?.due_this_month_counts, month) : null;
  const items = state === "ready" ? (data.this_month_installments ?? []) : [];
  const total = state === "ready" ? (counts.parts.length === 0 ? fmtMoney({ amount: "0.00", currency: data.items?.[0]?.currency ?? "BRL" }) : aggregateText(totals?.due_this_month)) : ABSENT;
  const unconverted = state === "ready" && isUnconverted(totals?.due_this_month);
  return (
    <Card data-spec={isMobile ? "L-M4" : "L9"} style={{ padding: isMobile ? CARD_PAD.mobile : CARD_PAD.desktop, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, ...(isMobile ? null : { height: "100%", boxSizing: "border-box" }) }}>
      <Label mobile={isMobile}>Parcelas deste mês</Label>
      {state === "loading" ? <SkelBlock height={MONEY_SIZES.metric.fontSize} width="50%" /> : <span data-spec="L10" style={{ ...(isMobile ? MONEY_SIZES.figure : MONEY_SIZES.metric), color: T.ink }}>{unconverted ? ABSENT : total}</span>}
      {unconverted ? <span style={{ ...TYPE.support, color: T.inkLight }}>{currencyBreakdown(totals.due_this_month)}</span> : null}
      {state === "ready" ? (
        <span data-spec={counts.parts.some((p) => p.key === "overdue") ? "L42" : "L11"} style={{ ...(isMobile ? TYPE.rowMeta : TYPE.support), color: T.inkLight }}>
          {counts.parts.length === 0 ? counts.lead : isMobile ? null : `${counts.lead} · `}
          {counts.parts.map((p, i) => (
            <React.Fragment key={p.key}>
              {i > 0 ? " · " : null}
              {p.key === "paid" ? strong(p.text, T.greenDeep) : p.key === "overdue" ? strong(p.text, T.redDeep) : p.text}
            </React.Fragment>
          ))}
        </span>
      ) : null}
      {state === "ready" && !isMobile ? (
        <div data-spec="L12" style={{ display: "flex", flexDirection: "column" }}>
          {items.map((it) => (
            <div key={`${it.debt_id}:${it.seq}`} style={{ display: "flex", alignItems: "center", gap: SPACE[8], padding: `${SPACE[6]}px 0`, borderTop: `1px solid ${T.grayLight}`, ...TYPE.support, color: T.ink }}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{`${fmtDayMonthShort(it.due_date)} · ${it.debt_name}`}</span>
              {it.status === "paid" ? <span style={{ ...TYPE.stateTag, color: T.greenDeep, background: T.greenLight, borderRadius: RADIUS.pill, padding: PILL_PAD }}>paga</span> : null}
              <span style={{ ...TYPE.supportStrong, marginLeft: "auto", whiteSpace: "nowrap" }}>{fmtMoney(it.amount)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

const fmtDayMonthShort = (ymd) => `${String(ymd).slice(8, 10)}/${String(ymd).slice(5, 7)}`;

/** Cartão “Juros que ainda vão correr” (L13–L16, L-M4). */
function InterestCard({ data, state, isMobile, onOpenDebt }) {
  const totals = data?.totals;
  const interest = totals?.future_interest;
  const warning = state === "ready" ? excludedWarning(totals, data?.items) : null;
  const unconverted = state === "ready" && isUnconverted(interest);
  const support = state === "ready" ? interestSupportText(data.items) : null;
  const value = state === "ready" ? (interest?.total ? aggregateText(interest) : ABSENT) : ABSENT;
  const unavailable = state === "ready" ? data.items.filter((i) => i.calculation?.status === "unavailable") : [];
  return (
    <Card data-spec={isMobile ? "L-M4" : "L13"} style={{ padding: isMobile ? CARD_PAD.mobile : CARD_PAD.desktop, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, ...(isMobile ? null : { height: "100%", boxSizing: "border-box" }) }}>
      <Label mobile={isMobile}>Juros que ainda vão correr</Label>
      {state === "loading" ? <SkelBlock height={MONEY_SIZES.metric.fontSize} width="50%" /> : <span data-spec="L14" style={{ ...(isMobile ? MONEY_SIZES.figure : MONEY_SIZES.metric), color: T.ink }}>{unconverted ? ABSENT : value}</span>}
      {unconverted ? <span style={{ ...TYPE.support, color: T.inkLight }}>{currencyBreakdown(interest)}</span> : null}
      {support && !isMobile ? <span data-spec="L15" style={{ ...TYPE.support, color: T.inkLight }}>{support}</span> : null}
      {state === "ready" && revolvingInterestNote(data.items) ? <span data-spec="L15-revolving" style={{ ...TYPE.support, color: T.inkLight }}>{revolvingInterestNote(data.items)}</span> : null}
      {warning ? (
        <div data-spec="L16" style={{ ...(isMobile ? { ...TYPE.kpiLabel } : TYPE.support), color: T.amberInk, background: isMobile ? "transparent" : T.amberLight, borderRadius: RADIUS.option, padding: isMobile ? 0 : `${SPACE[8]}px ${SPACE[12]}px`, ...(isMobile ? null : { marginTop: "auto" }) }}>
          {isMobile ? (
            <button type="button" onClick={() => warning.first && onOpenDebt(warning.first.debt_id)} style={{ ...TYPE.kpiLabel, color: T.amberInk, border: 0, background: "transparent", padding: 0, textAlign: "left", cursor: "pointer", minHeight: TOUCH_TARGET }}>
              {`${warning.count === 1 ? "1 dívida sem taxa fica fora" : `${warning.count} dívidas sem taxa ficam fora`} ›`}
            </button>
          ) : (
            <>
              {`! ${warning.lead} · `}
              {warning.first ? <button type="button" onClick={() => onOpenDebt(warning.first.debt_id)} style={{ ...TYPE.link, color: T.amberInk, border: 0, background: "transparent", padding: 0, cursor: "pointer" }}>{`${warning.first.name} ›`}</button> : null}
            </>
          )}
        </div>
      ) : null}
      {unavailable.map((i) => (
        <span key={i.id} style={{ ...TYPE.support, color: T.inkLight }}>{`${i.name} está com a conta indisponível agora e fica fora desta soma.`}</span>
      ))}
    </Card>
  );
}

/** Cartão combinado no celular (ListaCelular 1): Parcelas deste mês + Juros que ainda vão correr numa linha por indicador. */
function MobileSecondaryCard({ data, state, today, onOpenDebt }) {
  const totals = data?.totals;
  const month = fmtMonthName(today);
  const counts = state === "ready" ? monthCountParts(totals?.due_this_month_counts, month) : null;
  const monthTotal = state === "ready" ? (counts.parts.length === 0 ? fmtMoney({ amount: "0.00", currency: data.items?.[0]?.currency ?? "BRL" }) : aggregateText(totals?.due_this_month)) : ABSENT;
  const monthUnconverted = state === "ready" && isUnconverted(totals?.due_this_month);

  const interest = totals?.future_interest;
  const warning = state === "ready" ? excludedWarning(totals, data?.items) : null;
  const interestUnconverted = state === "ready" && isUnconverted(interest);
  const interestValue = state === "ready" ? (interest?.total ? aggregateText(interest) : ABSENT) : ABSENT;
  const unavailable = state === "ready" ? data.items.filter((i) => i.calculation?.status === "unavailable") : [];

  return (
    <Card style={{ padding: `${SPACE[4]}px ${SPACE[16]}px`, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", minWidth: 0 }}>
      <div data-spec="L-M4" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SPACE[10], padding: `${SPACE[10]}px 0` }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
          <Label mobile>Parcelas deste mês</Label>
          {state === "ready" ? (
            <span data-spec={counts.parts.some((p) => p.key === "overdue") ? "L42" : "L11"} style={{ ...TYPE.rowMeta, color: T.inkLight }}>
              {counts.parts.length === 0 ? counts.lead : counts.parts.map((p, i) => (
                <React.Fragment key={p.key}>
                  {i > 0 ? " · " : null}
                  {p.key === "paid" ? strong(p.text, T.greenDeep) : p.key === "overdue" ? strong(p.text, T.redDeep) : p.text}
                </React.Fragment>
              ))}
            </span>
          ) : null}
          {monthUnconverted ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{currencyBreakdown(totals.due_this_month)}</span> : null}
        </div>
        {state === "loading" ? <SkelBlock height={MONEY_SIZES.figure.fontSize} width="40%" /> : (
          <span data-spec="L10" style={{ ...MONEY_SIZES.figure, color: T.ink, whiteSpace: "nowrap" }}>{monthUnconverted ? ABSENT : monthTotal}</span>
        )}
      </div>
      <div data-spec="L-M4" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SPACE[10], padding: `${SPACE[10]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
          <Label mobile>Juros que ainda vão correr</Label>
          {interestUnconverted ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{currencyBreakdown(interest)}</span> : null}
          {warning ? (
            <button data-spec="L16" type="button" onClick={() => warning.first && onOpenDebt(warning.first.debt_id)} style={{ ...TYPE.chipLabel, color: T.amberInk, border: 0, background: "transparent", padding: 0, textAlign: "left", cursor: "pointer" }}>
              {`${warning.count === 1 ? "1 dívida sem taxa fica fora" : `${warning.count} dívidas sem taxa ficam fora`} ›`}
            </button>
          ) : null}
          {unavailable.map((i) => (
            <span key={i.id} style={{ ...TYPE.rowMeta, color: T.inkLight }}>{`${i.name} está com a conta indisponível agora e fica fora desta soma.`}</span>
          ))}
        </div>
        {state === "loading" ? <SkelBlock height={MONEY_SIZES.figure.fontSize} width="40%" /> : (
          <span data-spec="L14" style={{ ...MONEY_SIZES.figure, color: T.ink, whiteSpace: "nowrap" }}>{interestUnconverted ? ABSENT : interestValue}</span>
        )}
      </div>
    </Card>
  );
}

/** Quarto indicador “Atrasos” (L41): só existe enquanto há atraso. */
function OverdueCard({ overdue, isMobile = false }) {
  return (
    <Card data-spec="L41" style={{ padding: CARD_PAD.desktop, borderRadius: RADIUS.card, display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0, ...(isMobile ? null : { height: "100%", boxSizing: "border-box" }) }}>
      <Label>Atrasos</Label>
      <span style={{ ...MONEY_SIZES.metric, color: T.redDeep }}>{aggregateText(overdue.amount)}</span>
      <span style={{ ...TYPE.support, color: T.inkLight }}>{`${overdue.count} ${overdue.count === 1 ? "parcela" : "parcelas"}`}</span>
    </Card>
  );
}

/**
 * Os indicadores do topo (B1 L4–L16, L41). Computador: 3 cartões `1.3fr 1fr 0.85fr` (4 com atraso; 768–959: o 1º na largura toda);
 * celular: “Quanto você deve” e um cartão único com os outros dois em linhas. `state`: loading | ready | error (números “—”).
 */
export function ListSummary({ data, state, isMobile, compact, today, onOpenDebt, onRetryCards }) {
  const overdue = state === "ready" ? data?.totals?.overdue : null;
  if (isMobile) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
        <OwedCard data={data} state={state} isMobile onRetryCards={onRetryCards} />
        <MobileSecondaryCard data={data} state={state} today={today} onOpenDebt={onOpenDebt} />
        {overdue ? <OverdueCard overdue={overdue} isMobile /> : null}
      </div>
    );
  }
  const columns = compact ? "1fr 1fr" : overdue ? "1.3fr 1fr 0.85fr 0.7fr" : "1.3fr 1fr 0.85fr";
  return (
    <div style={{ display: "grid", gridTemplateColumns: columns, gap: SPACE[16], alignItems: "stretch" }}>
      <div style={{ ...(compact ? { gridColumn: "1 / -1" } : null), height: "100%" }}><OwedCard data={data} state={state} onRetryCards={onRetryCards} /></div>
      <MonthCard data={data} state={state} today={today} />
      <InterestCard data={data} state={state} onOpenDebt={onOpenDebt} />
      {overdue ? <OverdueCard overdue={overdue} /> : null}
    </div>
  );
}
