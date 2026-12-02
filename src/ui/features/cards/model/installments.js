import { toCents, addMonths, compareInvoice } from "./format.js";

const isCount = (v) => Number.isInteger(v) && v >= 0;

/** N1: quantas parcelas faltam depois da atual (não conta a atual). `null` sem dado. */
export function remainingInstallments(n, total) {
  if (!isCount(n) || !isCount(total)) return null;
  return Math.max(0, total - n);
}

/** N1: "3/10 · faltam 7", "9/10 · falta 1", "10/10 · última". Sem texto para à vista (N ≤ 1) ou sem dado. */
export function installmentLabel(n, total) {
  if (!isCount(n) || !isCount(total) || total <= 1) return null;
  if (n > total) return `${n}/${total}`;
  const left = total - n;
  if (left === 0) return `${n}/${total} · última`;
  return `${n}/${total} · ${left === 1 ? "falta 1" : `faltam ${left}`}`;
}

/** N1 (Extrato): colunas "3/10" e "faltam 7"; "—" onde não há texto. */
export function installmentColumns(n, total) {
  if (!isCount(n) || !isCount(total) || total <= 1) return { ratio: "—", remaining: "—" };
  const ratio = `${n}/${total}`;
  if (n > total) return { ratio, remaining: "—" };
  const left = total - n;
  return { ratio, remaining: left === 0 ? "última" : left === 1 ? "falta 1" : `faltam ${left}` };
}

/**
 * N2: valor que falta da compra = `remaining_amount` da série (todas as parcelas não pagas) menos as parcelas da mesma
 * série nas faturas não pagas até a aberta (`by_invoice` sem as "forecast"). Nunca parcela × falta. `null` se algo não é conhecido.
 */
export function purchaseRemainingCents({ remainingBalance, byInvoice, seriesId }) {
  if (!remainingBalance || remainingBalance.complete === false || !Array.isArray(byInvoice) || seriesId == null) return null;
  const serie = (remainingBalance.series ?? []).find((s) => String(s.series_id) === String(seriesId));
  const total = serie ? toCents(serie.remaining_amount) : null;
  if (total == null) return null;
  let inFatura = 0;
  for (const entry of byInvoice) {
    if (entry.status === "forecast" || entry.status === "paid") continue;
    for (const item of entry.installments ?? []) {
      if (String(item.series_id) !== String(seriesId)) continue;
      const c = toCents(item.amount);
      if (c == null) return null;
      inFatura += c;
    }
  }
  return total - inFatura;
}

/**
 * N3: fatura da última parcela = fatura da parcela n + falta meses. Com o inventário (`by_invoice[].installments[]`) da série,
 * a última entrada dela manda (uma parcela movida sozinha quebra a sequência).
 */
export function lastInstallmentInvoice({ invoice, n, total, seriesId, byInvoice }) {
  if (seriesId != null && Array.isArray(byInvoice)) {
    let last = null;
    for (const entry of byInvoice) {
      if (!entry?.invoice || !(entry.installments ?? []).some((i) => String(i.series_id) === String(seriesId))) continue;
      if (!last || compareInvoice(entry.invoice, last) > 0) last = entry.invoice;
    }
    if (last) return { year: last.year, month: last.month };
  }
  const left = remainingInstallments(n, total);
  if (!invoice || left == null) return null;
  return addMonths(invoice, left);
}
