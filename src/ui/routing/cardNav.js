import { FC } from "./searchContract.js";
import { cardAllTransactionsPath, cardCommitmentsPath, invoiceDashboardPath } from "./invoiceRoute.js";

/** O hub de cartões com o cartão selecionado: o destino do "voltar" das telas de dentro de um cartão. */
/** O nome do cartão no centro do topo do celular ("Principal ••4821"). */
export function cardTitleLabel(card) {
  return `${card.description || card.brand || "Cartão"} ••${card.last4 || "••••"}`;
}

export function cardHubTarget(cardId) {
  return { to: "/cards", search: { [FC.VIEW]: "new", [FC.HUB_CARD]: cardId } };
}

/** "Voltar" das telas de dentro do cartão (SPEC §6): a tela inicial com este cartão escolhido, `/cards?card={public_id}`. */
export function cardHomeTarget(cardId) {
  return { to: "/cards", search: { [FC.HUB_CARD]: cardId } };
}

/** As abas de dentro do cartão, na ordem em que aparecem; cada uma é uma rota. */
export const CARD_TABS = ["invoices", "ledger", "commitments"];

/**
 * Caminho de uma aba. Faturas precisa da fatura (`year`/`month`): sem ela devolve `null`
 * em vez de inventar um mês.
 */
export function cardTabPath(cardId, tab, { year, month } = {}) {
  if (tab === "ledger") return cardAllTransactionsPath(cardId);
  if (tab === "commitments") return cardCommitmentsPath(cardId);
  if (tab === "invoices" && Number.isInteger(Number(year)) && Number.isInteger(Number(month)) && year != null && month != null) {
    return invoiceDashboardPath(cardId, year, month);
  }
  return null;
}

/** Qual aba o caminho mostra (`null` fora das três). */
export function cardTabFromPathname(pathname) {
  const p = String(pathname ?? "").replace(/\/$/, "");
  if (/^\/cards\/[^/]+\/invoices\/\d+\/\d+$/.test(p)) return "invoices";
  if (/^\/cards\/[^/]+\/transactions$/.test(p)) return "ledger";
  if (/^\/cards\/[^/]+\/commitments$/.test(p)) return "commitments";
  return null;
}
