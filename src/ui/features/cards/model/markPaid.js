import { fmtCents, ddmm, monthName } from "./format.js";
import { cardShortName } from "./cardLabels.js";

export const FUTURE_DATE_ERROR = "A data do pagamento não pode ser depois de hoje.";
export const ALREADY_PAID_ERROR = "Esta fatura já está marcada como paga.";

/**
 * N37: janela "Marcar como paga". Data padrão = hoje (local), nunca depois de hoje; conta escolhível, padrão `card.account_id`,
 * só contas na moeda do cartão; valor = total da fatura (só leitura); total desconhecido bloqueia (T162).
 * `form` = { paidDate?, accountId? } (o que a pessoa já mexeu).
 */
export function markPaidForm({ card, invoice, accounts, today, form = {}, isMobile = false }) {
  const currency = invoice.currency ?? card.currency ?? null;
  let options = (accounts ?? []).filter((a) => a.currency === (card.currency ?? currency));
  if (options.length === 0 && card.account_id) options = (accounts ?? []).filter((a) => a.id === card.account_id);
  const chosen = form.accountId ?? card.account_id ?? null;
  const accountId = options.some((a) => a.id === chosen) ? chosen : null;
  const date = form.paidDate ?? today;
  const dateError = date > today ? FUTURE_DATE_ERROR : null;
  const error = invoice.status === "paid" ? ALREADY_PAID_ERROR : null;
  const valueText = fmtCents(invoice.totalCents, currency);
  const name = cardShortName(card);
  const limitBack = invoice.totalCents == null ? "o valor desta fatura" : valueText;
  const lead = "O valor sai do saldo da conta escolhida na data informada.";
  const explanation = isMobile ? `${lead} O limite volta a ter ${limitBack}.` : `${lead} O limite do ${name} volta a ter ${limitBack}.`;
  const canSubmit = invoice.status === "closed" && !error && !dateError && accountId != null && invoice.totalCents != null;
  return {
    title: `Marcar fatura de ${monthName(invoice.month)} como paga`,
    context: `${name} · ${invoice.isOverdue ? "venceu" : "vence"} ${ddmm(invoice.dueDate)} · ${valueText}`,
    date, dateError, error, options, accountId, valueText, explanation, canSubmit,
    request: { paid_date: date, account_id: accountId },
  };
}
