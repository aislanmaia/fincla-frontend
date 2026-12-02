import { compareInvoice } from "./format.js";

/** N39: cartão ativo = sem `archived_at` (api#590). */
export const isActiveCard = (card) => card?.archived_at == null;

/** N39: carteira (só ativos), "Ver todos os cartões (N)", "Cartões arquivados (N) ›", 1 cartão, vazio. */
export function walletSummary(cards) {
  const list = cards ?? [];
  const active = list.filter(isActiveCard);
  const archived = list.filter((c) => !isActiveCard(c));
  const state = active.length === 0 ? (archived.length > 0 ? "only-archived" : "empty") : active.length === 1 ? "single" : "many";
  return {
    active,
    archived,
    state,
    seeAllLabel: active.length >= 2 ? `Ver todos os cartões (${active.length})` : null,
    archivedLabel: archived.length >= 1 ? `Cartões arquivados (${archived.length}) ›` : null,
    addAnother: state === "single",
    addAnotherLabel: state === "single" ? "+ Adicionar outro cartão" : null,
    lastPurchases: state === "single" ? 6 : 4,
  };
}

const matchesUrl = (card, urlCard) => urlCard != null && (String(card.id) === String(urlCard) || (card.public_id != null && String(card.public_id) === String(urlCard)));

/**
 * N40: ordem da carteira. À frente: o cartão da URL (`?card=`); senão a vencida mais antiga; senão a fechada de menor vencimento;
 * senão o primeiro. Os demais mantêm a ordem. `entries` = [{ card, focus }] (foco = N10, fatura normalizada); arquivados ficam fora.
 */
export function walletOrder(entries, { urlCard = null } = {}) {
  const list = (entries ?? []).filter((e) => isActiveCard(e.card));
  const byUrl = list.findIndex((e) => matchesUrl(e.card, urlCard));
  const earliest = (items) => items.sort((a, b) => String(a.focus.dueDate).localeCompare(String(b.focus.dueDate)) || compareInvoice(a.focus, b.focus))[0];
  let front = byUrl >= 0 ? list[byUrl] : null;
  if (!front) front = earliest(list.filter((e) => e.focus && e.focus.status === "closed" && e.focus.isOverdue)) ?? null;
  if (!front) front = earliest(list.filter((e) => e.focus && e.focus.status === "closed" && !e.focus.isOverdue)) ?? null;
  if (!front) front = list[0] ?? null;
  return front ? [front, ...list.filter((e) => e !== front)] : [];
}

// Vitrine (SPEC §2.B B9 / SHOWCASE): cartão com proporção 380/220, no máximo 380 de largura, gaps da prancha 24 (colunas) × 20 (linhas), legenda 44, mínimo 8 por página.
const SHOWCASE = { maxWidth: 380, ratio: 220 / 380, gapX: 24, gapY: 20, legend: 44, minPerPage: 8 };

/** N41: cartões por página = colunas × linhas que cabem na área medida da grade. */
export function showcasePageSize({ areaWidth, areaHeight }) {
  const { maxWidth, ratio, gapX, gapY, legend, minPerPage } = SHOWCASE;
  if (!(areaWidth > 0) || !(areaHeight > 0)) return minPerPage;
  const cols = Math.max(1, Math.ceil((areaWidth + gapX) / (maxWidth + gapX)));
  const cardWidth = Math.min(maxWidth, (areaWidth - gapX * (cols - 1)) / cols);
  const cellHeight = cardWidth * ratio + legend;
  const rows = Math.max(1, Math.floor((areaHeight + gapY) / (cellHeight + gapY)));
  return Math.max(minPerPage, cols * rows);
}

/** N41: a página `page` (1-based): fatia, "Próximos N" e "1 / 2". */
export function showcasePage({ total, perPage, page }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(pages, Math.max(1, page));
  const start = (current - 1) * perPage;
  const end = Math.min(total, start + perPage);
  const next = Math.min(perPage, total - end);
  return { start, end, pages, page: current, nextLabel: current < pages ? `Próximos ${next}` : null, indicator: `${current} / ${pages}` };
}

/** N42: faixa de layout pela largura do conteúdo. */
export function layoutBand(width) {
  if (width < 768) return "mobile";
  if (width < 960) return "tablet";
  if (width < 1536) return "desktop";
  if (width < 2240) return "three-columns";
  return "two-bands";
}

