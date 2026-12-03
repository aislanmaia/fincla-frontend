import { cardShortName } from "../cards/model/cardLabels.js";
import { daysBetween, ddmm, fmtCents } from "../cards/model/format.js";
import { nextDue } from "../cards/model/payable.js";

/**
 * N14 em campos separados para o tile "Próximo vencimento": a tela compõe o texto, nunca recorta o texto de dinheiro.
 * Mesma regra de `nextDue` (não paga, não vencida, ativa, total > 0, hoje ou depois); o `status` e o texto do vazio vêm de `nextDue`.
 * Devolve { status, text } quando não há vencimento, ou { status: "ok", date, cardName, amountText, others } com o valor na moeda da fatura.
 */
export function nextDueParts(entries, today) {
  const base = nextDue(entries, today);
  if (base.status !== "ok") return base;
  const cands = [];
  for (const { card, unpaid } of entries ?? []) {
    if (card?.archived_at != null) continue;
    for (const inv of unpaid ?? []) {
      if (!inv || inv.status === "paid" || inv.isOverdue || !inv.dueDate || inv.totalCents == null || inv.totalCents <= 0) continue;
      if (today && daysBetween(today, inv.dueDate) < 0) continue;
      cands.push({ card, inv, currency: inv.currency ?? card.currency ?? null });
    }
  }
  const min = cands.map((c) => c.inv.dueDate).sort()[0];
  const same = cands.filter((c) => c.inv.dueDate === min);
  const first = same[0];
  return { status: "ok", date: ddmm(min), cardName: cardShortName(first.card), amountText: fmtCents(first.inv.totalCents, first.currency), others: same.length - 1, cardId: first.card.id };
}
