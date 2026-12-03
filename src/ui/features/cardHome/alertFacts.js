import { compareInvoice, daysBetween, ddmm, fmtCents, monthName, plural } from "../cards/model/format.js";

/** A fatura a que o aviso se refere (vencida: a do mês dele; fechada que vence: a em foco do cartão). Outros avisos: `null`. */
/**
 * Fatos do detalhe do aviso (TI.90) para os avisos que nascem de uma fatura (vencida; fechada que vence). Montados aqui, na tela, a partir
 * das faturas já lidas do cartão (`entry` = { card, focus, open, overdue }): "Valor · R$ 315,76" / "Venceu · 17/11 (há 10 dias)" /
 * "Fatura de dezembro · R$ 529,41 · aberta, vence 17/12". Sem a fatura (ou sem a seguinte) a linha não aparece; valor ausente é "—".
 * Os demais avisos (limite, sem limite, termina em) não têm fatos de fatura: `null`.
 */
export function alertInvoice(alert, entry) {
  if (!entry) return null;
  if (alert.kind === "overdue") return (entry.overdue ?? []).find((o) => alert.id === `overdue:${entry.card.id}:${o.year}-${String(o.month).padStart(2, "0")}`) ?? null;
  if (alert.kind === "due-soon") return entry.focus ?? null;
  return null;
}

export function alertFacts(alert, entry, today) {
  const invoice = alertInvoice(alert, entry);
  if (!invoice) return null;

  const facts = [{ label: "Valor", value: fmtCents(invoice.totalCents, invoice.currency) }];
  if (invoice.dueDate) {
    const days = daysBetween(today, invoice.dueDate);
    if (alert.kind === "overdue") {
      const late = Number.isFinite(invoice.daysOverdue) ? invoice.daysOverdue : days == null ? null : -days;
      facts.push({ label: "Venceu", value: late == null ? ddmm(invoice.dueDate) : `${ddmm(invoice.dueDate)} (há ${plural(late, "dia", "dias")})` });
    } else {
      facts.push({ label: "Vence", value: days == null ? ddmm(invoice.dueDate) : `${ddmm(invoice.dueDate)} (em ${plural(days, "dia", "dias")})` });
    }
  }
  const next = entry.open;
  if (next && next.dueDate && compareInvoice(next, invoice) > 0) {
    facts.push({ label: `Fatura de ${monthName(next.month)}`, value: `${fmtCents(next.totalCents, next.currency)} · aberta, vence ${ddmm(next.dueDate)}` });
  }
  return facts;
}

/** Completa `alerts` com os fatos de fatura; o aviso que já traz `facts` (limite a conferir) fica como está. `entries` = a carteira. */
export function withFacts(alerts, entries, today) {
  return alerts.map((alert) => {
    if (alert.facts) return alert;
    const facts = alertFacts(alert, entries.find((e) => e.card.id === alert.cardId), today);
    return facts ? { ...alert, facts } : alert;
  });
}
