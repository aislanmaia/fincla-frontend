import { cardTitleLabel } from "../../../routing/cardNav.js";
import { toCents, currencyOf, fmtCents, ddmm, monthName, monthShort, addDays, addMonths, compareInvoice, daysInMonth, ymd, parseYmd, capitalize } from "./format.js";

const BRANDS = { mastercard: "Mastercard", visa: "Visa", elo: "Elo", amex: "American Express", hipercard: "Hipercard" };

/** N27: nome da bandeira; vazio → null (a linha omite). */
export function brandName(brand) {
  const key = String(brand ?? "").trim().toLowerCase();
  if (!key) return null;
  return BRANDS[key] ?? capitalize(key);
}

/** N45: "Principal ••4821"; sem descrição "Mastercard ••4821". Reaproveita `cardTitleLabel` para os casos sem dado. */
export function cardTitle(card) {
  if (card?.description) return cardTitleLabel(card);
  return cardTitleLabel({ ...card, brand: brandName(card?.brand) });
}

/** Nome curto (avisos, legenda): a descrição; sem ela, "Visa ••4821". */
export function cardShortName(card) {
  if (card?.description) return card.description;
  return [brandName(card?.brand), card?.last4 ? `••${card.last4}` : ""].filter(Boolean).join(" ") || "Cartão";
}

/** Regra de ciclo em vigor para a fatura {year, month}: a última com início ≤ a fatura; sem regra, os dias do cartão. */
export function cycleDaysFor(card, invoice) {
  let rule = null;
  for (const r of card?.cycle_rules ?? []) {
    if (compareInvoice({ year: r.effective_year, month: r.effective_month }, invoice) <= 0) rule = r;
  }
  return rule ? { closingDay: rule.closing_day, dueDay: rule.due_day } : { closingDay: card?.closing_day ?? null, dueDay: card?.due_day ?? null };
}

/** Data de fechamento e de vencimento de uma fatura (mês do fechamento), pelo ciclo do cartão; dia 31 em mês de 30 → 30. */
export function invoiceDates(card, invoice) {
  const { closingDay, dueDay } = cycleDaysFor(card, invoice);
  if (!closingDay || !dueDay) return { closingDate: null, dueDate: null };
  const closingDate = ymd(invoice.year, invoice.month, Math.min(closingDay, daysInMonth(invoice.year, invoice.month)));
  const dueRef = dueDay > closingDay ? invoice : addMonths(invoice, 1);
  const dueDate = ymd(dueRef.year, dueRef.month, Math.min(dueDay, daysInMonth(dueRef.year, dueRef.month)));
  return { closingDate, dueDate };
}

/** Fatura (mês do fechamento) em que uma compra de `date` cai, pelas regras de ciclo (T117: aberta sem lançamento). */
export function invoiceForDate(card, date) {
  const p = parseYmd(date);
  if (!p) return null;
  const same = { year: p.y, month: p.m };
  const { closingDate } = invoiceDates(card, same);
  if (!closingDate) return null;
  return date < closingDate ? same : addMonths(same, 1);
}

const money = (v, card) => fmtCents(toCents(v), card?.currency || currencyOf(v));

/**
 * N27: "{Bandeira} · fecha dia {c} · vence dia {v} · limite R$ {L}" e a regra futura de ciclo.
 * `currentInvoice` = {year, month} da fatura aberta, para saber o que é "em vigor" e o que é futuro.
 */
export function cardLine(card, { currentInvoice = null } = {}) {
  const limitCents = toCents(card?.credit_limit);
  const parts = [brandName(card?.brand), `fecha dia ${card?.closing_day}`, `vence dia ${card?.due_day}`, limitCents ? `limite ${money(card.credit_limit, card)}` : "limite não informado"].filter(Boolean);
  let futureRule = null;
  if (currentInvoice) {
    const next = (card?.cycle_rules ?? []).find((r) => compareInvoice({ year: r.effective_year, month: r.effective_month }, currentInvoice) > 0);
    if (next) futureRule = `Da fatura de ${monthName(next.effective_month)} em diante: vence dia ${next.due_day}, fecha dia ${next.closing_day}. Ver`;
  }
  return { text: parts.join(" · "), futureRule };
}

/** N28 curto: "compra hoje → fatura de nov". `invoice` = a aberta ({year, month}) ou, sem ela, o cálculo por `cycle_rules`. */
export function purchaseTodayShort(card, { invoice = null, today }) {
  const inv = invoice ?? invoiceForDate(card, today);
  return inv ? `compra hoje → fatura de ${monthShort(inv.month)}` : null;
}

/** N28 longo: "Fatura de {mês} (fecha DD/MM, vence DD/MM)." */
export function purchaseTodayLong(card, { invoice = null, closingDate = null, dueDate = null, today }) {
  const inv = invoice ?? invoiceForDate(card, today);
  if (!inv) return null;
  const computed = invoiceDates(card, inv);
  return `Fatura de ${monthName(inv.month)} (fecha ${ddmm(closingDate ?? computed.closingDate)}, vence ${ddmm(dueDate ?? computed.dueDate)}).`;
}

/** N29: "compras a partir de DD/MM entram na fatura de {mês}" — DD/MM = o dia do fechamento da aberta (a compra feita NESSE dia já vai para a seguinte, como no backend); mês = a fatura seguinte. */
export function purchaseNextText(card, { invoice = null, closingDate = null, today }) {
  const inv = invoice ?? invoiceForDate(card, today);
  if (!inv) return null;
  const closing = closingDate ?? invoiceDates(card, inv).closingDate;
  if (!closing) return null;
  const next = addMonths(inv, 1);
  return `compras a partir de ${ddmm(closing)} entram na fatura de ${monthName(next.month)}`;
}
