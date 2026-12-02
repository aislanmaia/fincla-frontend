import { lastInstallmentInvoice } from "./installments.js";
import { toCents, currencyOf, fmtCents, fmtPercent1, monthName, shortMonthYear, addMonths, compareInvoice } from "./format.js";

/** N57a: a "já prevista" = a 1ª entrada de `by_invoice` DEPOIS da aberta; total = `projected_total`. */
export function forecastEntry(byInvoice) {
  const list = byInvoice ?? [];
  const open = list.findIndex((e) => e.status === "open");
  const entry = list.slice(open + 1).find((e) => e.status === "forecast");
  return entry ? { invoice: entry.invoice, entry, totalCents: toCents(entry.projected_total) } : null;
}

/**
 * N57b: partes da barra "já prevista". Parcelas · Assinaturas (esperadas mensais + já lançadas) · Plano anual · Outras compras (só se > 0).
 * Parte zero some; a soma tem de fechar com `projected_total` em centavos (`consistent`).
 */
export function forecastParts(entry) {
  if (!entry) return null;
  const c = (k) => toCents(entry[k]);
  const installments = c("installments_amount");
  const posted = c("posted_amount");
  const recurringPosted = c("recurring_posted_amount");
  const monthly = c("expected_monthly_amount");
  const annual = c("expected_annual_amount");
  const total = c("projected_total");
  if ([installments, posted, recurringPosted, monthly, annual, total].some((v) => v == null)) return null;
  const all = [
    { id: "installments", label: "Parcelas", cents: installments },
    { id: "subscriptions", label: "Assinaturas", cents: monthly + recurringPosted },
    { id: "annual", label: "Plano anual", cents: annual },
    { id: "other", label: "Outras compras", cents: posted - installments - recurringPosted },
  ];
  const parts = all.filter((p) => p.cents > 0);
  return { parts, totalCents: total, consistent: parts.reduce((a, p) => a + p.cents, 0) === total, layout: parts.length === 4 ? "2x2" : "row" };
}

/** N59: comprometimento mensal = (parcelas da aberta + assinaturas mensais) ÷ limite, 1 casa; ≥ 30% é "Elevado". */
export function commitmentRatio({ installmentsCents, monthlyTotalCents, limitCents }) {
  if (limitCents == null || limitCents === 0) return { noLimit: true, text: "Limite não informado" };
  if (installmentsCents == null || monthlyTotalCents == null) return null;
  const percent = Math.round(((installmentsCents + monthlyTotalCents) * 1000) / limitCents) / 10;
  return { percent, text: `${fmtPercent1(percent)}%`, elevated: percent >= 30 };
}

const monthYear = (inv) => `${monthName(inv.month)}/${String(inv.year).slice(-2)}`;

/**
 * N60: "Quando alivia" por compra: a fatura seguinte à da última parcela, com o valor que sai = o da ÚLTIMA parcela
 * (que pode ter o centavo ajustado). A última vem do dado (`by_invoice[].installments[]`), não da conta. Série fora da janela fica de fora.
 */
export function reliefList({ byInvoice, series, currency = null }) {
  if (!Array.isArray(byInvoice)) return [];
  const out = [];
  for (const s of series ?? []) {
    let last = null;
    for (const e of byInvoice) {
      const items = (e.installments ?? []).filter((i) => String(i.series_id) === String(s.series_id));
      if (items.length && (!last || compareInvoice(e.invoice, last.invoice) > 0)) last = { invoice: e.invoice, items };
    }
    if (!last) continue;
    // Soma todas as parcelas da série na fatura da última (duas movidas para lá).
    const parts = last.items.map((i) => toCents(i.amount));
    if (parts.some((c) => c == null)) continue;
    const cents = parts.reduce((x, c) => x + c, 0);
    // N60: vale a última ENTRADA da série. Só "fora da janela" quando a parcela de número `total` não aparece em nenhuma entrada
    // da série: aí vale a fatura de n + falta (N3), a partir da parcela de maior número.
    const all = byInvoice.flatMap((e) => (e.installments ?? []).filter((i) => String(i.series_id) === String(s.series_id)).map((i) => ({ i, invoice: e.invoice })));
    const top = all.reduce((a, b) => (Number(b.i.installment_number) > Number(a.i.installment_number) ? b : a));
    const total = Number(top.i.total_installments);
    const beyond = Number.isFinite(total) && !all.some((x) => Number(x.i.installment_number) === total);
    const lastInvoice = beyond ? lastInstallmentInvoice({ invoice: top.invoice, n: Number(top.i.installment_number), total }) : last.invoice;
    if (!lastInvoice) continue;
    const money = currencyOf(last.items[0].amount, currency);
    const relief = addMonths(lastInvoice, 1);
    out.push({
      seriesId: s.series_id, description: s.description, lastInvoice: { year: lastInvoice.year, month: lastInvoice.month },
      reliefInvoice: relief, amountCents: cents, estimated: beyond, text: `Fatura de ${monthYear(relief)} · −${fmtCents(cents, money)}`,
    });
  }
  return out.sort((a, b) => compareInvoice(a.reliefInvoice, b.reliefInvoice) || a.description.localeCompare(b.description, "pt"));
}

/** N60a: o número de cima = a fatura seguinte à última parcela do cartão (a da última compra). */
export function reliefHeadline(list) {
  if (!list || list.length === 0) return null;
  const last = list.reduce((a, b) => (compareInvoice(b.reliefInvoice, a.reliefInvoice) > 0 ? b : a));
  return { valueLabel: shortMonthYear(last.reliefInvoice), detail: `última parcela na fatura de ${shortMonthYear(last.lastInvoice)}` };
}
