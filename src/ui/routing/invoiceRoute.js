import { FC, isRealYmd } from "./searchContract.js";

/**
 * Caminho do dashboard de uma fatura. Único ponto que conhece o formato:
 * quem linka (Hub do cartão) e quem registra a rota (finclaRouter) leem daqui.
 */
export const INVOICE_ROUTE_PATTERN = "cards/$cardId/invoices/$year/$month";
export const CARD_ALL_TRANSACTIONS_ROUTE_PATTERN = "cards/$cardId/transactions";
export const CARD_COMMITMENTS_ROUTE_PATTERN = "cards/$cardId/commitments";
/** Os mesmos caminhos como filhos da rota-pai `cards/$cardId` (a moldura do cartão). */
export const CARD_INVOICES_TAB_PATTERN = "invoices/$year/$month";
export const CARD_LEDGER_TAB_PATTERN = "transactions";
export const CARD_COMMITMENTS_TAB_PATTERN = "commitments";

const PUBLIC_CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isValidPublicCardId = (cardId) => PUBLIC_CARD_ID.test(String(cardId ?? ""));

export function cardAllTransactionsPath(cardId) {
  return `/cards/${encodeURIComponent(String(cardId))}/transactions`;
}

export function cardCommitmentsPath(cardId) {
  return `/cards/${encodeURIComponent(String(cardId))}/commitments`;
}

export function invoiceDashboardPath(cardId, year, month) {
  return `/cards/${encodeURIComponent(String(cardId))}/invoices/${Number(year)}/${Number(month)}`;
}

/** `year`/`month` da URL só valem como inteiros reais de calendário. */
export function isValidInvoiceParams({ cardId, year, month }) {
  const y = Number(year);
  const m = Number(month);
  return (
    isValidPublicCardId(cardId) &&
    Number.isInteger(y) && y >= 1900 && y <= 2100 &&
    Number.isInteger(m) && m >= 1 && m <= 12
  );
}

/**
 * Link para o Extrato do cartão já filtrado: `invoice` ({ year, month }), `categoryId`, `query` (texto),
 * `kind` ("one_off" | "installment" | "recurring" | "refund"), `week` ({ from, to }, datas `YYYY-MM-DD`) e
 * `highlightTransactionId` (a linha destacada). Só entra o que veio; semana incompleta ou invertida não entra.
 */
export function cardLedgerLink(cardId, { invoice, categoryId, query, kind, week, highlightTransactionId } = {}) {
  const search = {};
  if (invoice?.year && invoice?.month) search[FC.LEDGER_INVOICE] = `${Number(invoice.year)}-${String(Number(invoice.month)).padStart(2, "0")}`;
  if (categoryId) search[FC.LEDGER_CATEGORY] = String(categoryId);
  if (query) search[FC.LEDGER_SEARCH] = String(query);
  if (kind) search[FC.LEDGER_KIND] = kind;
  if (isRealYmd(week?.from) && isRealYmd(week?.to) && week.from <= week.to) search[FC.LEDGER_WEEK] = `${week.from}..${week.to}`;
  if (highlightTransactionId != null && highlightTransactionId !== "") search[FC.LEDGER_ROW] = String(highlightTransactionId);
  return { to: cardAllTransactionsPath(cardId), search };
}
