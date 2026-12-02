import { toCents, currencyOf, fmtCents, ddmm, daysBetween, plural, monthName } from "./format.js";
import { limitState, usageComposition } from "./limit.js";
import { installmentLabel, lastInstallmentInvoice } from "./installments.js";
import { cardShortName } from "./cardLabels.js";
import { isActiveCard } from "./wallet.js";

/** Até quantos dias antes do vencimento uma fatura fechada vira "Atenção" (regra de produção, `DUE_WARNING_DAYS`). */
export const DUE_WARNING_DAYS = 7;
const LEVEL_ORDER = { urgent: 0, attention: 1, ok: 2 };
// Dentro de um nível, a ordem da tabela N43a (TI.18 / FinalHomeD): vencida, fechada que vence, limite a conferir, sem limite, termina.
const KIND_ORDER = { overdue: 0, "due-soon": 1, "limit-check": 2, "no-limit": 3, ending: 4 };
const PAY_ACTIONS = ["Marcar como paga", "Ver fatura"];

/**
 * N43/N43a: "O que precisa da sua atenção". `cards` já na ordem da carteira; cada item:
 * `{ card, focus (N10, normalizada), overdue: /overdue-invoices.items[], usage?: {overdueCents, openCents, futureCents}, endingSoon: ending_soon[] }`.
 * Fontes que entram: vencida (Urgente) · fechada que vence em ≤ 7 dias, limite a conferir, sem limite (Atenção) · "termina em" (Em dia).
 * Só cartões ativos; regra sem fonte de produção não entra (T26).
 */
export function buildAttention(cards, today) {
  const out = [];
  (cards ?? []).forEach(({ card, focus, overdue, usage, endingSoon, currentInvoice = null, byInvoice = null }, order) => {
    if (!isActiveCard(card)) return;
    const cardName = cardShortName(card);
    const base = { cardId: card.id, cardName, order };
    const money = (v) => fmtCents(toCents(v), currencyOf(v, card.currency));

    for (const item of overdue ?? []) {
      const [, month] = String(item.month).split("-").map(Number);
      const days = item.days_overdue;
      out.push({
        ...base, id: `overdue:${card.id}:${item.month}`, level: "urgent", kind: "overdue", separator: true,
        text: `Fatura de ${monthName(month)} vencida`,
        detail: `${money(item.amount)} · venceu em ${ddmm(item.due_date)}${Number.isFinite(days) ? `, há ${plural(days, "dia", "dias")}` : ""}`,
        actions: PAY_ACTIONS,
      });
    }

    if (focus && focus.status === "closed" && !focus.isOverdue && focus.totalCents != null && focus.totalCents > 0) {
      const days = daysBetween(today, focus.dueDate);
      if (days != null && days >= 0 && days <= DUE_WARNING_DAYS) {
        out.push({
          ...base, id: `due-soon:${card.id}:${focus.year}-${focus.month}`, level: "attention", kind: "due-soon", separator: true,
          text: days === 0 ? "Fatura fechada vence hoje" : `Fatura fechada vence em ${plural(days, "dia", "dias")}`,
          detail: `${fmtCents(focus.totalCents, focus.currency ?? card.currency)} · vence em ${ddmm(focus.dueDate)}`,
          actions: PAY_ACTIONS,
        });
      }
    }

    const limit = limitState(card);
    if (limit.state === "conferir") {
      const composition = usage ? usageComposition({ usedCents: limit.usedCents, ...usage, currency: limit.currency }) : null;
      out.push({
        ...base, id: `limit-check:${card.id}`, level: "attention", kind: "limit-check", separator: true,
        text: "Limite a conferir",
        detail: `Lançamentos passam ${fmtCents(limit.excessCents, limit.currency)} do limite cadastrado`,
        facts: [
          { label: "Limite cadastrado", value: fmtCents(limit.limitCents, limit.currency) },
          { label: "Lançamentos que ocupam o limite", value: fmtCents(limit.usedCents, limit.currency) },
          ...(composition ? [{ label: "Composição", value: composition.text }] : []),
        ],
        actions: ["Editar limite"],
      });
    } else if (limit.state === "sem-limite") {
      out.push({ ...base, id: `no-limit:${card.id}`, level: "attention", kind: "no-limit", separator: false, text: "sem limite informado", detail: null, actions: ["Informar limite"] });
    }

    for (const e of endingSoon ?? []) {
      // `ending_soon[]` conta a parcela atual em `remaining_installments` (até a api#585): n = total − restantes + 1, falta = restantes − 1.
      const n = e.total_installments - e.remaining_installments + 1;
      const left = e.remaining_installments - 1;
      const label = installmentLabel(n, e.total_installments);
      // "termina em {mês}" = fatura da última parcela (N3); nunca o `last_installment_month` do fio (mês do vencimento).
      const last = lastInstallmentInvoice({ invoice: currentInvoice, n, total: e.total_installments, seriesId: e.series_id, byInvoice });
      if (!last) continue;
      out.push({
        ...base, id: `ending:${card.id}:${e.description}:${last.year}-${last.month}`, level: "ok", kind: "ending", separator: true,
        text: `${e.description} termina em ${monthName(last.month)}`,
        detail: label ? `parcela ${label}${left === 1 ? ` de ${money(e.monthly_amount)}` : ""}` : null,
        actions: [],
      });
    }
  });
  return out
    .map((a, i) => ({ a, i }))
    .sort((x, y) => LEVEL_ORDER[x.a.level] - LEVEL_ORDER[y.a.level] || KIND_ORDER[x.a.kind] - KIND_ORDER[y.a.kind] || x.a.order - y.a.order || x.i - y.i)
    .map(({ a }) => a);
}

/** N43: o card mostra 3 avisos (2 no celular) + "Ver todos (N)"; o rodapé conta o que ficou escondido. */
export function attentionView(alerts, { isMobile = false } = {}) {
  const list = alerts ?? [];
  const limit = isMobile ? 2 : 3;
  const shown = list.slice(0, limit);
  const hidden = list.slice(limit);
  const urgent = hidden.filter((a) => a.level === "urgent").length;
  const attention = hidden.filter((a) => a.level === "attention").length;
  const ok = hidden.filter((a) => a.level === "ok").length;
  const footer = [urgent > 0 && `+${plural(urgent, "aviso urgente", "avisos urgentes")}`, attention > 0 && `+${plural(attention, "aviso", "avisos")} de atenção`, ok > 0 && `${ok} em dia`].filter(Boolean).join(" · ");
  return { shown, total: list.length, seeAllLabel: hidden.length > 0 ? `Ver todos (${list.length})` : null, footer: footer || null };
}
