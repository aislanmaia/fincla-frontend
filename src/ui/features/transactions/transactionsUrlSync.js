import { FC } from "../../routing/searchContract.js";

/**
 * O que o estado dos filtros de Lançamentos escreve de volta na URL (`/transactions`).
 * Contrato: docs/FRONTEND_TRANSACTIONS_DEEP_LINK.md ("Os parâmetros ficam na URL").
 *
 *  - `fc_type`, `fc_status`, `fc_account`: o mesmo — ficam enquanto o filtro correspondente está ativo e saem com ele.
 *  - `fc_category`: ids das categorias do filtro, separados por vírgula, enquanto houver filtro de categoria.
 *  - `fc_from`/`fc_to`: só acompanham o período quando ele JÁ veio do link; um período escolhido na tela não vira
 *    parâmetro (a regra é "o link se mantém coerente", não "toda escolha vira link").
 */

/** Ids do filtro de categoria no formato do parâmetro (`""` = sem filtro). */
export function categorySlug(cats) {
  return Array.isArray(cats) ? cats.filter((c) => c != null && String(c).trim() !== "").map(String).join(",") : "";
}

/**
 * Próximo `search` para refletir o filtro, ou `null` quando a URL já está em sincronia (nada a gravar).
 * @param {Record<string, unknown>} search — search atual
 * @param {{ cats?: string[], period?: string, customFrom?: string, customTo?: string, type?: string, settlement?: string, accountSel?: string[] }} filters
 */
const TYPE_TO_URL = { despesa: "expense", receita: "income" };
const SETTLEMENT_TO_URL = { pagas: "paid", "a-pagar": "to_pay" };

export function nextSearchForFilters(search, { cats, period, customFrom, customTo, type, settlement, accountSel }) {
  const next = { ...search };
  let changed = false;

  const sync = (key, wanted) => {
    const current = search[key] == null ? "" : String(search[key]);
    if ((wanted ?? "") === current) return;
    changed = true;
    if (wanted) next[key] = wanted;
    else delete next[key];
  };
  sync(FC.TX_TYPE, TYPE_TO_URL[type]);
  sync(FC.TX_STATUS, SETTLEMENT_TO_URL[settlement]);
  sync(FC.TX_ACCOUNT, Array.isArray(accountSel) ? accountSel.filter(Boolean).join(",") : "");

  const slug = categorySlug(cats);
  const currentSlug = String(search[FC.CATEGORY] ?? "").trim();
  if (slug !== currentSlug) {
    changed = true;
    if (slug) next[FC.CATEGORY] = slug;
    else delete next[FC.CATEGORY];
  }

  if (search[FC.TX_FROM] != null && search[FC.TX_TO] != null) {
    const ranged = (period === "custom" || period === "rel") && customFrom && customTo;
    if (ranged) {
      if (customFrom !== search[FC.TX_FROM] || customTo !== search[FC.TX_TO]) {
        changed = true;
        next[FC.TX_FROM] = customFrom;
        next[FC.TX_TO] = customTo;
      }
    } else {
      changed = true;
      delete next[FC.TX_FROM];
      delete next[FC.TX_TO];
    }
  }

  return changed ? next : null;
}
