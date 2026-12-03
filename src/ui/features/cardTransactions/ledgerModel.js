import { fmtCount } from "../../formatters.js";
import { installmentColumns } from "../cards/model/installments.js";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** A parcela única que a linha carrega, quando a compra é parcelada (2+). */
export function installmentOf(row) {
  const first = Array.isArray(row.installment_info) && row.installment_info.length === 1 ? row.installment_info[0] : null;
  return first && first.total_installments > 1 ? first : null;
}

/** Parcelas que ainda faltam depois desta; `null` quando a linha não é parcelada. */
export function remainingInstallments(row) {
  const part = installmentOf(row);
  return part ? Math.max(0, part.total_installments - part.installment_number) : null;
}

/**
 * Mês previsto da última parcela ("mar/27"), contando mês a mês a partir do vencimento
 * desta parcela. É uma previsão do cronograma regular: a listagem não traz as demais.
 */
export function forecastEnd(row) {
  const part = installmentOf(row);
  const base = String(part?.due_date || row.date || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(base);
  if (!part || !match) return null;
  const index = Number(match[1]) * 12 + (Number(match[2]) - 1) + remainingInstallments(row);
  return `${MONTHS[index % 12]}/${String(Math.floor(index / 12)).slice(2)}`;
}

/**
 * Subtotal assinado de um grupo de linhas: despesa soma, estorno/receita abate.
 * `null` quando as linhas misturam moedas — somar moedas diferentes seria inventar um número.
 */
export function groupSubtotal(rows, cardCurrency) {
  const currencies = new Set(rows.map((row) => row.value_currency ?? cardCurrency ?? null));
  if (currencies.size !== 1) return null;
  const [currency] = [...currencies];
  if (!currency) return null;
  const amount = rows.reduce((sum, row) => sum + (row.type === "refund" || row.type === "income" ? -1 : 1) * Math.abs(Number(row.value) || 0), 0);
  return { amount, currency };
}

const STATUS = { paid: ["Paga", "green"], confirmed: ["A pagar", "blue"], pending: ["Pendente", "amber"], cancelled: ["Cancelada", "gray"] };

/** Situação como a tela mostra ("A pagar", "Paga"…) e o tom do selo; status desconhecido sai com o código da API. */
export function statusInfo(row) {
  if (row.type === "refund" && row.status !== "cancelled") return { text: "Estorno", tone: "green" };
  const [text, tone] = STATUS[row.status] ?? [row.status || "Situação indisponível", "gray"];
  return { text, tone };
}

export const statusLabel = (row) => statusInfo(row).text;

/** Chave do dia usada para agrupar a lista e para recolher/expandir os grupos. */
export const dayKey = (row) => String(row.date || "").slice(0, 10) || "undated";

// ---------------------------------------------------------------------------------------------------------------------
// Extrato (FE-T07): regras puras das linhas da lista (§2.G, N32–N35, D58–D65)
// ---------------------------------------------------------------------------------------------------------------------

const cents = (value) => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Math.round(Number(value) * 100));

/** A moeda da linha: a própria; senão a do cartão; nunca uma moeda suposta. */
export const rowCurrency = (row, cardCurrency) => row?.value_currency ?? cardCurrency ?? null;

/** Parcelada = a linha carrega uma parcela de compra com N ≥ 2 (N32). */
export const isInstallmentRow = (row) => installmentOf(row) != null;

/** N33: a coluna Status. Vazia na linha comum; nunca "A pagar"/"Paga". `movedMonth` só vale na sessão. */
export function rowStatusText(row, movedMonth = null) {
  if (row.type === "refund") return "Estorno";
  const refunded = row.refunds_summary;
  if (refunded && refunded.count > 0) {
    const back = cents(refunded.total_value);
    const bought = cents(row.value);
    // Valor do estorno desconhecido: sem selo (nunca "Estornada" por suposição).
    if (back != null && bought != null) return back < Math.abs(bought) ? "Estorno parcial" : "Estornada";
  }
  return movedMonth ? `Movida para ${MONTH_NAMES[movedMonth - 1]}` : "";
}

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Valor assinado da linha em centavos para somar: despesa soma, estorno abate. `null` = valor desconhecido. */
export function signedCents(row) {
  const value = cents(row.value);
  if (value == null) return null;
  return (row.type === "refund" || row.type === "income" ? -1 : 1) * Math.abs(value);
}

/**
 * Soma por moeda (N9): nunca soma moedas; linha sem valor ou sem moeda fica FORA da soma e conta em `unknown` (nunca vira zero).
 * @returns {{ slices: { currency: string, cents: number }[], unknown: number }}
 */
export function sumByCurrency(rows, cardCurrency = null) {
  const sums = new Map();
  let unknown = 0;
  for (const row of rows) {
    const value = signedCents(row);
    const currency = rowCurrency(row, cardCurrency);
    if (value == null || !currency) { unknown += 1; continue; }
    sums.set(currency, (sums.get(currency) ?? 0) + value);
  }
  return { slices: [...sums].map(([currency, total]) => ({ currency, cents: total })), unknown };
}

/** Texto de uma soma por moedas: "R$ 133,94", "R$ 10,00 + US$ 5,00"; sem nenhum valor conhecido, "—"; com linha sem valor, "· 1 sem valor". */
export function sumText(sum, format) {
  const text = sum.slices.length === 0 ? "—" : sum.slices.map((slice) => format(slice.cents, slice.currency)).join(" + ");
  return sum.unknown > 0 && sum.slices.length > 0 ? `${text} · ${sum.unknown} sem valor` : text;
}

/** D65: "2 selecionados · R$ 133,94" (a soma das marcadas, por moeda). */
export function selectionLine(rows, selectedIds, cardCurrency, format) {
  const chosen = new Set(selectedIds);
  const picked = rows.filter((row) => chosen.has(row.id));
  const count = picked.length;
  return { count, text: `${count} ${count === 1 ? "selecionado" : "selecionados"} · ${sumText(sumByCurrency(picked, cardCurrency), format)}` };
}

/**
 * N32: o que a lista mostra, em ordem. O grupo "Parcelas desta fatura" vem primeiro e só existe com UMA fatura e sem busca (T123);
 * o resto vem agrupado por dia (mais recente primeiro) quando `byDay`, senão numa lista contínua.
 */
export function listSections({ rows, singleInvoice, searching, byDay }) {
  const split = singleInvoice && !searching;
  const parcels = split ? rows.filter(isInstallmentRow) : [];
  const rest = split ? rows.filter((row) => !isInstallmentRow(row)) : rows;
  const days = [];
  if (byDay) {
    for (const row of rest) {
      const key = dayKey(row);
      if (days.at(-1)?.key !== key) days.push({ key, rows: [] });
      days.at(-1).rows.push(row);
    }
  }
  return { parcels, days: byDay ? days : null, rest };
}

/** D59/N3: "jun/27" — a FATURA da última parcela (fatura desta parcela + as que faltam), nunca o vencimento. À vista: "—". */
export function lastInstallmentLabel(row) {
  const part = installmentOf(row);
  if (!part || !row.invoice?.year || !row.invoice?.month) return "—";
  const left = Math.max(0, part.total_installments - part.installment_number);
  const index = row.invoice.year * 12 + (row.invoice.month - 1) + left;
  return `${MONTHS[index % 12]}/${String(Math.floor(index / 12)).slice(-2)}`;
}

/**
 * "Movida para {mês}" só na sessão: guarda a fatura em que cada linha foi vista pela 1ª vez; se uma recarga a traz em outra
 * fatura, ela foi movida. Devolve o novo mapa de "vistas" e o mês de cada linha movida.
 */
export function trackMoves(seen, rows) {
  const next = new Map(seen);
  const moved = {};
  for (const row of rows) {
    const inv = row.invoice;
    if (!inv?.year || !inv?.month) continue;
    const key = inv.year * 12 + inv.month;
    if (!next.has(row.id)) next.set(row.id, key);
    else if (next.get(row.id) !== key) moved[row.id] = inv.month;
  }
  return { seen: next, moved };
}

// ---------------------------------------------------------------------------------------------------------------------
// Extrato no celular (FE-T08): regras puras das linhas e da folha do resumo (§2.H EC.03–EC.16)
// ---------------------------------------------------------------------------------------------------------------------

const shortDay = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" });
const asDate = (value) => {
  const d = new Date(`${String(value ?? "").slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};
/** "27 nov.": o dia curto de uma data ISO; sem data legível, "—". */
export const dayText = (value) => { const d = asDate(value); return d ? shortDay.format(d).replace(" de ", " ") : "—"; };
/** Data da linha: a da COMPRA (nunca o vencimento da parcela). */
export const purchaseDate = (row) => installmentOf(row)?.purchase_date ?? row.date;

/**
 * EC.09: a meta sob o nome. Parcelada: "{n}/{N} · faltam {k}" (como as colunas do computador: "falta 1", "última"); à vista:
 * "Crédito à vista · {dd mmm.}". Busca em várias faturas acrescenta "Fatura de {mês}" (D63); o Status só quando difere (N33).
 */
export function mobileRowMeta(row, { showInvoice = false, movedMonth = null } = {}) {
  const part = installmentOf(row);
  const cols = installmentColumns(part?.installment_number, part?.total_installments);
  const base = part ? (cols.remaining === "—" ? cols.ratio : `${cols.ratio} · ${cols.remaining}`) : `Crédito à vista · ${dayText(purchaseDate(row))}`;
  const invoice = showInvoice && row.invoice?.month ? `Fatura de ${MONTH_NAMES[row.invoice.month - 1]}` : null;
  return [base, invoice, rowStatusText(row, movedMonth) || null].filter(Boolean).join(" · ");
}

/** EC.12: a frase da folha do resumo. */
/** "{n} lançamento(s)"; contagem ausente é "—" (nunca 0: ausência não é zero). */
export const countText = (count) => (count == null || !Number.isFinite(Number(count)) ? "—" : `${fmtCount(count)} ${Number(count) === 1 ? "lançamento" : "lançamentos"}`);

export const recorteSentence = ({ recorte, total, count }) => `${recorte} · ${total} · ${countText(count)}. Toque numa categoria ou semana para ver os lançamentos.`;

/** EC.14: "{p}%" de cada categoria sobre o total do recorte (arredondado); `rows` = linhas da legenda ({ name, cents }). */
export function categoryShares(rows) {
  const total = rows.reduce((sum, row) => sum + (row.cents ?? 0), 0);
  return Object.fromEntries(rows.map((row) => [row.name, total > 0 ? Math.round(((row.cents ?? 0) * 100) / total) : 0]));
}

/** EC.16 (T138): o aviso depois do toque que filtra. */
export const filterNoticeText = ({ category = null, weekLabel = null }) => (category ? `Mostrando só ${category}` : `Mostrando só a semana ${weekLabel}`);

/** EC.04a: "Filtros" ou "Filtros · {n}" com filtros ativos. */
export const filtersChipLabel = (count) => (count > 0 ? `Filtros · ${count}` : "Filtros");
