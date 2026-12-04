import { useState } from "react";

import { Btn } from "../../components/primitives.jsx";
import { ListRow, RowGroup } from "../../components/RowGroup.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { BADGE_PAD, Skel, Strong } from "./CommitmentsCard.jsx";
import { ddmm, fmtCents, monthName, monthShort, plural, toCents } from "../cards/model/format.js";

const ORDER = { price_increase: 0, new: 1, renews_soon: 2, low_usage: 3, stopped: 4 };
const MAX_VISIBLE = 5;

const yearlyOf = (a) => toCents(a.item?.yearly_amount) ?? toCents(a.yearly_impact) ?? 0;
/** N55: subiu, nova, renova, uso pouco, parou; dentro de cada tipo, o maior valor por ano primeiro. */
export const sortAlerts = (alerts) => [...(alerts ?? [])].sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9) || yearlyOf(b) - yearlyOf(a));

const joinNames = (names) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);
const B = Strong;

const monthIndex = (i) => i.year * 12 + i.month;
/** Months of the (up to) 3 invoices a new subscription showed up in, oldest first. The API's `invoices` wins; else the distinct invoices of the history (one invoice can hold several charges). */
function newInvoiceMonths(alert) {
  const given = (alert.invoices ?? []).filter((i) => i?.month);
  const source = given.length > 0 ? given : (alert.item?.history ?? []).map((h) => h.invoice).filter((i) => i?.month);
  const distinct = [...new Map(source.map((i) => [monthIndex(i), i])).values()].sort((a, b) => monthIndex(b) - monthIndex(a)).slice(0, 3);
  return distinct.reverse().map((i) => monthShort(i.month));
}

/** Pure: the head chip and the sentence of one alert (CP.23–CP.32). `null` = not enough data (the card does not draw). */
export function alertView(alert, currency) {
  const money = (v) => fmtCents(toCents(v), currency);
  const item = alert.item;
  const cur = toCents(alert.amount);
  if (alert.type === "price_increase") {
    const prev = toCents(alert.previous_amount ?? item?.previous_amount);
    const at = item?.changed_in_invoice ?? alert.invoices?.[0] ?? null;
    if (cur == null || prev == null || !at) return null;
    const diff = cur - prev;
    const yearly = toCents(alert.yearly_impact) ?? diff * 12;
    return {
      tone: "amber", pill: `Subiu +${fmtCents(diff, currency)}`,
      body: <>Passou de <B>{fmtCents(prev, currency)}</B> para <B>{fmtCents(cur, currency)}</B> na fatura de {monthName(at.month)}: <B>+{fmtCents(diff, currency)}/mês</B>, +{fmtCents(yearly, currency)} por ano.</>,
      buttons: ["detail:Ver histórico de preço", "ack:Entendi"],
    };
  }
  if (alert.type === "new") {
    const months = newInvoiceMonths(alert);
    const day = item?.history?.[0]?.date ? Number(item.history[0].date.slice(8, 10)) : null;
    if (cur == null || months.length === 0 || day == null) return null;
    return {
      tone: "blue", pill: "Nova assinatura",
      body: <><B>{fmtCents(cur, currency)}</B> em {joinNames(months)}, sempre perto do dia {day}. Já somada nos totais acima.</>,
      buttons: ["ack:Entendi", "dismiss:Não é assinatura"],
    };
  }
  if (alert.type === "renews_soon") {
    const next = item?.next_charge;
    if (cur == null || !next) return null;
    return {
      tone: "amber", pill: alert.due_in_days == null ? "Renova em breve" : `Renova em ${plural(alert.due_in_days, "dia", "dias")}`,
      body: <><B>{fmtCents(cur, currency)}</B> em {ddmm(next.date)}, na fatura de {monthName(next.invoice.month)}. Se não quiser renovar, cancele antes dessa data.</>,
      buttons: ["ack:Entendi"],
    };
  }
  if (alert.type === "low_usage") {
    const yearly = toCents(alert.yearly_impact) ?? toCents(item?.yearly_amount);
    if (cur == null || yearly == null) return null;
    return {
      tone: "amber", pill: "Uso pouco",
      body: <><B>{fmtCents(cur, currency)}/mês</B>, marcada por você como uso pouco. Cancelar libera <B>{fmtCents(yearly, currency)} por ano</B>.</>,
      buttons: ["detail:Ver assinatura", "continue:Continuo usando"],
    };
  }
  if (alert.type === "stopped") {
    const last = item?.history?.[0]?.invoice;
    if (cur == null || !last || !alert.invoices?.length) return null;
    return {
      tone: "gray", pill: "Parou de cobrar?",
      body: <>Última cobrança de <B>{fmtCents(cur, currency)}</B> na fatura de {monthName(last.month)}. Não apareceu {alert.invoices.length === 1 ? "na fatura" : "nas faturas"} de {joinNames(alert.invoices.map((i) => monthName(i.month)))}. Se você cancelou, está tudo certo.</>,
      buttons: ["ack:Entendi"],
    };
  }
  return null;
}

/** Pure (CC.14–CC.19): the one-line detail under the name of an alert row on the phone. `null` = not enough data. */
export function alertDetail(alert, currency) {
  const money = (v) => fmtCents(toCents(v), currency);
  const item = alert.item;
  if (!alertView(alert, currency)) return null;
  if (alert.type === "price_increase") {
    const prev = alert.previous_amount ?? item?.previous_amount;
    const at = item?.changed_in_invoice ?? alert.invoices?.[0];
    return `${money(prev)} → ${money(alert.amount)} em ${monthShort(at.month)}`;
  }
  if (alert.type === "new") return `${money(alert.amount)} em ${joinNames(newInvoiceMonths(alert))}`;
  if (alert.type === "renews_soon") return `${money(alert.amount)} em ${ddmm(item.next_charge.date)}`;
  if (alert.type === "low_usage") return `${money(alert.amount)}/mês · libera ${fmtCents(toCents(alert.yearly_impact) ?? toCents(item?.yearly_amount), currency)}/ano`;
  return `última ${money(alert.amount)} em ${monthShort(item.history[0].invoice.month)} · faltou em ${joinNames(alert.invoices.map((i) => monthShort(i.month)))}`;
}

const PILL = {
  amber: { background: T.amberLight, color: T.amberInk },
  blue: { background: T.blueLight, color: T.blueDeep },
  gray: { background: T.grayLight, color: T.inkMid },
};

/**
 * CP.19–CP.34: "Merece atenção". Os avisos na ordem N55, no máximo 5 ("Ver todos (N)" mostra o resto e some). Os botões ficam
 * em espera (`pending`) até a resposta; a linha só sai depois dela (o dado recarregado), nunca antes.
 */
export function RecurringAlerts({ resource, currency, pending, onAck, onDismiss, onContinue, onDetail }) {
  const [all, setAll] = useState(false);
  if (resource.status === "error") return <div data-testid="attention-section"><SectionError text="Não foi possível carregar os avisos." onRetry={resource.retry} /></div>;
  if (resource.status !== "ready") return <div data-testid="attention-section"><Skel height={96} /></div>;
  const list = sortAlerts(resource.alerts).map((a) => ({ alert: a, view: alertView(a, currency) })).filter((x) => x.view);
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, MAX_VISIBLE);
  const run = (kind, alert) => {
    if (kind === "ack") onAck(alert);
    else if (kind === "dismiss") onDismiss(alert.item);
    else if (kind === "continue") onContinue(alert.item);
    else onDetail(alert);
  };
  return (
    <section data-testid="attention-section" aria-labelledby="attention-title" style={{ display: "flex", flexDirection: "column", gap: SPACE[10], minWidth: 0 }}>
      <h2 id="attention-title" style={{ ...TYPE.cardTitleMobile, color: T.ink, margin: 0 }}>{`Merece atenção · ${list.length}`}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: SPACE[12] }}>
        {shown.map(({ alert, view }) => (
          <div key={alert.id} data-testid="alert-card" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, padding: `${SPACE[14]}px ${SPACE[16]}px`, display: "flex", flexDirection: "column", gap: SPACE[8], minWidth: 0 }}>
            <span data-testid="alert-head" style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap" }}>
              <span style={{ ...TYPE.verdict, ...PILL[view.tone], padding: BADGE_PAD, borderRadius: RADIUS.pill }}>{view.pill}</span>
              <span style={{ ...TYPE.stateTag, color: T.ink }}>{alert.name}</span>
            </span>
            <p style={{ ...TYPE.support, color: T.ink, margin: 0 }}>{view.body}</p>
            <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
              {view.buttons.map((spec) => {
                const [kind, label] = spec.split(":");
                return <Btn key={kind} variant="secondary" size="sm" disabled={pending} onClick={() => run(kind, alert)}>{label}</Btn>;
              })}
            </div>
          </div>
        ))}
      </div>
      {!all && list.length > MAX_VISIBLE ? (
        <button type="button" onClick={() => setAll(true)} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, minHeight: 36, alignSelf: "flex-start", cursor: "pointer" }}>{`Ver todos (${list.length})`}</button>
      ) : null}
    </section>
  );
}

/**
 * CC.11–CC.22: "Merece atenção" no celular: um grupo de linhas (N55), no máximo 5 ("Ver todos (N)" mostra o resto e some). Tocar na linha
 * abre o detalhe (`onOpen(alert, event)`); as ações vivem nas folhas, não na linha.
 */
export function RecurringAlertsList({ resource, currency, onOpen }) {
  const [all, setAll] = useState(false);
  if (resource.status === "error") return <div data-testid="attention-section"><SectionError text="Não foi possível carregar os avisos." onRetry={resource.retry} /></div>;
  if (resource.status !== "ready") return <div data-testid="attention-section"><Skel height={96} /></div>;
  const list = sortAlerts(resource.alerts).map((a) => ({ alert: a, view: alertView(a, currency) })).filter((x) => x.view);
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, MAX_VISIBLE);
  return (
    <div data-testid="attention-section">
      <RowGroup title={`Merece atenção · ${list.length}`}>
        {shown.map(({ alert, view }) => (
          <ListRow key={alert.id} name={alert.item?.cadence === "annual" ? `${alert.name} · anual` : alert.name} meta={alertDetail(alert, currency)} chevron
            value={<span style={{ ...TYPE.verdict, ...PILL[view.tone], padding: BADGE_PAD, borderRadius: RADIUS.pill, whiteSpace: "nowrap" }}>{view.pill}</span>} onPress={(event) => onOpen(alert, event)} />
        ))}
        {!all && list.length > MAX_VISIBLE ? (
          <button type="button" onClick={() => setAll(true)} style={{ ...TYPE.link, display: "block", width: "100%", minHeight: TOUCH_TARGET, padding: `0 ${SPACE[14]}px`, textAlign: "left", color: T.blue, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer" }}>{`Ver todos (${list.length})`}</button>
        ) : null}
      </RowGroup>
    </div>
  );
}
