import { T } from "../../../tokens.js";
import {
  ABSENT, toCents, fmtCents, fmtSignedCents, fmtPercent1, monthName, addMonths, ddmm, plural, daysBetween,
} from "./format.js";
import { usagePercent, limitLine } from "./limit.js";
import { cycleText } from "./invoiceStatus.js";

const signedPct = (n) => (n == null ? null : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtPercent1(n)}%`);
const previousMonthName = (year, month) => monthName(addMonths({ year, month }, -1).month);

/**
 * N22: comparação com a fatura anterior. Δ em centavos; % vem do BE (1 casa). Sem anterior → null (a linha some);
 * anterior 0 → só o Δ (sem %).
 */
export function comparison({ totalCents, previousCents, changePct, year, month, currency }) {
  if (totalCents == null || previousCents == null) return null;
  const delta = totalCents - previousCents;
  const direction = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const prevName = previousMonthName(year, month);
  const pct = previousCents === 0 || changePct == null ? null : signedPct(Number(changePct));
  const abs = fmtCents(Math.abs(delta), currency);
  const arrow = direction === "up" ? "↑ " : direction === "down" ? "↓ " : "";
  return {
    direction,
    tone: direction === "flat" ? "neutral" : direction,
    deltaCents: delta,
    pctText: pct,
    // Variação zero: sem seta, tom neutro ("Igual a {mês anterior} · R$ X").
    text: direction === "flat" ? `Igual a ${prevName} · ${fmtCents(previousCents, currency)}` : `${arrow}${abs}${pct ? ` (${pct})` : ""} vs ${prevName} · ${fmtCents(previousCents, currency)}`,
    insideValue: direction === "flat" ? fmtCents(0, currency) : fmtSignedCents(delta, currency),
    insideMeta: `${pct && direction !== "flat" ? `${pct} · ` : ""}${prevName} fechou em ${fmtCents(previousCents, currency)}`,
  };
}

/** N23: média de 6 meses. Média nula ou menos de 2 faturas → null ("—"). */
export function sixMonthAverage({ totalCents, averageCents, count, currency }) {
  if (totalCents == null || averageCents == null || !Number.isFinite(count) || count < 2) return null;
  const delta = totalCents - averageCents;
  const direction = delta > 0 ? "above" : delta < 0 ? "below" : "equal";
  const label = count < 6 ? `média de ${count} faturas` : "média";
  const pct = averageCents === 0 ? null : fmtPercent1((Math.abs(delta) / averageCents) * 100);
  const suffix = direction === "equal" || pct == null ? "" : direction === "above" ? ` · ${pct}% acima` : ` · ${pct}% abaixo · Bom`;
  return {
    direction,
    deltaCents: delta,
    pctValue: averageCents === 0 ? null : (Math.abs(delta) / averageCents) * 100,
    value: fmtSignedCents(delta, currency),
    meta: `${label} ${fmtCents(averageCents, currency)}${suffix}`,
  };
}

/** N24: categorias por total desc (empate alfabético); desconhecido por último. `limit` = 3 na tela inicial. */
export function categoryList(breakdown, { limit = null } = {}) {
  const list = (breakdown ?? []).map((c) => ({
    id: c.category_id ?? null,
    name: c.category_name,
    totalCents: toCents(c.total),
    percent: c.percentage == null || !Number.isFinite(Number(c.percentage)) ? null : Math.round(Number(c.percentage)),
    percentage: c.percentage ?? null,
    color: c.category_color ?? null,
  }));
  list.sort((a, b) => {
    if (a.totalCents == null || b.totalCents == null) return (a.totalCents == null) - (b.totalCents == null) || a.name.localeCompare(b.name, "pt");
    return b.totalCents - a.totalCents || a.name.localeCompare(b.name, "pt");
  });
  return limit == null ? list : list.slice(0, limit);
}

/** N25: pílula da categoria. A cor é a da categoria (o tom claro/escuro vem de `colorTone`); sem cor, o neutro — nunca por posição. */
export function categoryPill(cat) {
  const base = cat?.category_color || null;
  return { label: cat?.category_name ?? "", title: cat?.category_name ?? "", base: base ?? T.categoryNeutral, neutral: !base, maxWidth: 160 };
}

/** N30: cabeçalho da fatura. Estorno fica à parte (não é compra do ciclo nem parcela). */
export function invoiceHeader({ year, month, cycle, dueDate, items, topCategory, currency }) {
  const list = items ?? [];
  const installments = list.filter((i) => i.modality !== "refund" && i.total_installments >= 2).length;
  const cash = list.filter((i) => i.modality === "cash" || (i.modality !== "refund" && !(i.total_installments >= 2))).length;
  const refundsCount = list.filter((i) => i.modality === "refund").length;
  const parts = [`Fatura de ${monthName(month)}`];
  const cycleLabel = cycle ? cycleText(cycle.start, cycle.end) : null;
  if (cycleLabel) parts.push(cycleLabel);
  parts.push(`vence ${ddmm(dueDate)}`);
  const n = installments + cash;
  const summary = [
    plural(n, "lançamento", "lançamentos"),
    `${plural(installments, "parcela", "parcelas")} e ${plural(cash, "compra", "compras")} do ciclo`,
    topCategory ? `maior categoria: ${topCategory.name} (${fmtCents(topCategory.totalCents, currency)})` : null,
  ].filter(Boolean).join(" · ");
  return { title: parts.join(" · "), summary, refundsCount, year };
}

// ---- N64 ------------------------------------------------------------------------------------------------------------
const MIN_BAR = 10;
const heightsOf = (values) => {
  const max = Math.max(...values);
  return values.map((v) => Math.max(MIN_BAR, max > 0 ? (v / max) * 100 : MIN_BAR));
};
const miniOf = (values) => (values.length && values.every((v) => v != null) ? { values, heights: heightsOf(values) } : null);

/** Acumulado até o dia `day` do ciclo: o último ponto com dia ≤ `day` (o acumulado não cai). `null` se não há ponto. */
function cumulativeAt(points, day) {
  let found = null;
  for (const p of points ?? []) if (p.day <= day && (found == null || p.day >= found.day)) found = p;
  return found ? toCents(found.cumulative) : null;
}

function paceRow(invoice, today, prevName, currency) {
  const pace = invoice.spending_pace;
  const current = pace?.current ?? [];
  const row = { id: "pace", label: "Ritmo do gasto", value: ABSENT, meta: null, mini: null };
  if (!pace || current.length === 0) return row;
  const closed = invoice.status !== "open";
  const lastDay = Math.max(...current.map((p) => p.day));
  const todayDay = daysBetween(pace.cycle_start, today);
  const day = closed || todayDay == null ? lastDay : Math.min(lastDay, Math.max(1, todayDay + 1));
  const sample = Array.from({ length: 6 }, (_, i) => Math.max(1, Math.round((day * (i + 1)) / 6)));
  const values = sample.map((d) => cumulativeAt(current, d));
  row.mini = miniOf(values);
  const nowCents = cumulativeAt(current, day);
  if (!pace.previous) {
    row.meta = `sem ${prevName} para comparar`;
    return row;
  }
  const prevCents = (pace.previous.points ?? []).length ? cumulativeAt(pace.previous.points, day) : null;
  if (nowCents == null || prevCents == null) return row;
  const delta = nowCents - prevCents;
  row.value = fmtSignedCents(delta, currency);
  row.meta = delta === 0 ? `igual a ${prevName}` : `${fmtCents(Math.abs(delta), currency)} a ${delta > 0 ? "mais" : "menos"} que ${prevName}`;
  return row;
}

function changesRow(invoice, prevName) {
  const row = { id: "changes", label: "O que mudou", value: ABSENT, meta: null, mini: null };
  const ch = invoice.changes;
  if (!ch) return row;
  if (!ch.previous_available) {
    row.meta = `Sem fatura de ${prevName} para comparar.`;
    return row;
  }
  const items = ch.items ?? [];
  const count = (f) => items.filter(f).length;
  const novas = count((i) => i.change_type === "new");
  const saiu = count((i) => i.change_type === "removed");
  const subiu = count((i) => i.change_type === "changed_value" && !(i.change_amount < 0));
  const caiu = count((i) => i.change_type === "changed_value" && i.change_amount < 0);
  const parts = [
    novas && `${novas} ${novas === 1 ? "nova" : "novas"}`,
    saiu && `${saiu} ${saiu === 1 ? "saiu" : "saíram"}`,
    subiu && `${subiu} ${subiu === 1 ? "subiu" : "subiram"}`,
    caiu && `${caiu} ${caiu === 1 ? "caiu" : "caíram"}`,
  ].filter(Boolean);
  row.value = String(novas + saiu + subiu + caiu);
  row.meta = parts.length ? parts.join(" · ") : null;
  return row;
}

/**
 * N64: os 6 temas do resumo da fatura no celular, em ordem fixa. Cada linha: { id, label, value, meta, mini|bar }.
 * Dado ausente → valor "—" e sem mini (nunca 0). Fatura sem lançamento → só Comparação e Limite.
 * `invoice` = InvoiceResponse (valores em número ou `{amount,currency}`); `limit` = `limitState`;
 * `historyTotals` = `total_amount` das 6 faturas que terminam na escolhida; `budgetCategoryIds` = categorias com orçamento (ou null).
 */
export function mobileSummary({ invoice, limit, today, currency, historyTotals = null, budgetCategoryIds = null }) {
  const [year, month] = String(invoice.month).split("-").map(Number);
  const prevName = previousMonthName(year, month);
  const totalCents = toCents(invoice.total_amount);

  const cmpAvg = sixMonthAverage({ totalCents, averageCents: toCents(invoice.six_month_average), count: invoice.six_month_average_invoices_count, currency });
  const pctNum = invoice.month_over_month_change == null || toCents(invoice.previous_month_total) == null ? null : Number(invoice.month_over_month_change);
  let cmpMeta = `vs ${prevName}`;
  if (cmpAvg && cmpAvg.pctValue != null && cmpAvg.direction !== "equal") cmpMeta += ` · ${fmtPercent1(cmpAvg.pctValue)}% ${cmpAvg.direction === "above" ? "acima" : "abaixo"} da média`;
  const history = Array.isArray(historyTotals) ? historyTotals.map(toCents) : [];
  const comparisonRow = {
    id: "comparison", label: "Comparação",
    value: pctNum == null ? ABSENT : signedPct(pctNum), meta: cmpMeta,
    mini: miniOf(history),
  };

  const pct = usagePercent(limit);
  const line = limitLine(limit);
  const limitRow = {
    id: "limit", label: "Limite usado agora",
    value: pct ? `${pct.percent}%` : ABSENT,
    meta: limit.state === "ok" ? `livre: ${fmtCents(limit.freeCents, limit.currency)} de ${fmtCents(limit.limitCents, limit.currency)}` : line.short,
    attention: Boolean(pct?.attention),
    bar: line.bar,
  };

  const isEmpty = invoice.items_count === 0;
  if (isEmpty) return [comparisonRow, limitRow];

  const cats = categoryList(invoice.category_breakdown);
  const top = cats[0] ?? null;
  const budgeted = Array.isArray(budgetCategoryIds) ? cats.filter((c) => budgetCategoryIds.includes(c.id)).length : null;
  const categoriesRow = {
    id: "categories", label: "Categorias",
    value: top && top.totalCents != null ? fmtCents(top.totalCents, currency) : ABSENT,
    meta: top ? `maior: ${top.name}${budgeted == null ? "" : budgeted === 0 ? " · sem orçamento" : ` · ${budgeted} com orçamento`}` : null,
    bar: top ? { segments: cats.map((c) => ({ percent: c.percentage == null ? null : Number(c.percentage), color: c.color })) } : null,
  };

  const cs = invoice.commitments_summary;
  const instCents = cs ? toCents(cs.installments_total) : null;
  const commitmentsRow = { id: "commitments", label: "Parcelas e estornos", value: ABSENT, meta: null, bar: null };
  if (cs && instCents != null) {
    commitmentsRow.value = fmtCents(instCents, currency);
    const refunds = cs.refunds_count > 0 ? ` · ${plural(cs.refunds_count, "estorno", "estornos")} · ${fmtCents(toCents(cs.refunds_total), currency)}` : " · nenhum estorno";
    commitmentsRow.meta = `${plural(cs.installments_count, "parcela", "parcelas")}${refunds}`;
    commitmentsRow.bar = totalCents ? { percent: Math.round((instCents / totalCents) * 100) } : null;
  }

  return [comparisonRow, limitRow, paceRow(invoice, today, prevName, currency), changesRow(invoice, prevName), categoriesRow, commitmentsRow];
}
