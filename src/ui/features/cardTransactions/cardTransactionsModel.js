import { categoryColorForCategory } from "../../data/categoryLabels.js";
import { invoiceItemTagNames, mapInvoiceItemToUi } from "../../data/creditCardsAdapter.js";
import { matchesValueRange } from "../transactions/filters/filtersToLegacyParams.js";
import { parseMoneyInput } from "../onboarding/onboardingValueUtils.js";
import { parseMoneyInputFor } from "../../money/moneyInput.js";

const amountOf = (value) => {
  if (value === null || value === undefined) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
};

const transactionDateKey = (value) => /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(value ?? "")?.[1] ?? "";

export function invoiceRows(items, { search = "", cats = [], tags = [], tagMode = "any", modality = "all", from = "", to = "", valueMin = "", valueMax = "", valueCurrency = null } = {}) {
  const query = search.trim().toLocaleLowerCase("pt-BR");
  return (items ?? [])
    .map((item) => {
      const row = mapInvoiceItemToUi(item);
      const date = transactionDateKey(item.transaction_date);
      return {
        ...row,
        data: /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : "—",
        dataKey: date,
        purchaseDate: item.purchase_info?.purchase_date ?? null,
        categoryId: item.tags?.categoria?.[0]?.id ?? "uncategorized",
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : "",
        transactionDate: date,
        // A busca olha a descrição como foi gravada, a mesma que `description` da API compara (#525): sem o
        // prefixo "Estorno:" da tela e sem o nome da categoria (que tem filtro próprio).
        rawDescription: String(item.description ?? ""),
      };
    })
    .filter((row) => (
      (!query || row.rawDescription.toLocaleLowerCase("pt-BR").includes(query)) &&
      (cats.length === 0 || cats.includes(row.categoryId)) &&
      (tags.length === 0 || (tagMode === "all" ? tags.every((tag) => row.tags.includes(tag)) : tags.some((tag) => row.tags.includes(tag)))) &&
      (modality === "all" || row.modality === modality) &&
      (!from || row.transactionDate >= from) && (!to || row.transactionDate <= to) &&
      (row.val == null ? !valueMin && !valueMax : matchesValueRange(Math.abs(row.val), valueMin, valueMax, valueCurrency))
    ));
}

export function categoryOptions(breakdown) {
  return (breakdown ?? []).filter((row) => row.category_name)
    .map((row) => ({ id: row.category_id == null ? "uncategorized" : String(row.category_id), name: row.category_name, color: row.category_color }));
}

/**
 * Nome exibido de uma categoria → cor, pelo catálogo da organização e pela
 * regra única das Transações (`catColor`): a cor da categoria no catálogo (a que
 * a pessoa edita), senão a chave estável do sistema, senão o mapa pelo nome.
 * O resumo da API só traz o nome; o catálogo traz a cor.
 * @param {{ label?: string; apiName?: string; systemKey?: string | null; color?: string | null }[]} catalog
 * @returns {(name: string) => string | null}
 */
export function categoryColorResolver(catalog) {
  return (name) => {
    const entry = (catalog ?? []).find((row) => row.label === name || row.apiName === name);
    if (!entry) return categoryColorForCategory({ label: name });
    return categoryColorForCategory({ color: entry.color ?? null, systemKey: entry.systemKey ?? null, label: name });
  };
}

/**
 * Linhas da legenda do "Resumo do recorte" (`rows` de CardTransactionsSummary). A cor sai de `colorOf`
 * (o resolvedor do catálogo): uma categoria, uma cor em toda tela.
 */
export function summaryLegendRows({ universe, sourceBy, chosenName, faded, colorOf, format }) {
  return universe.map((name) => {
    const cents = sourceBy.has(name) ? sourceBy.get(name) : 0;
    const state = chosenName === name ? "chosen" : faded ? "faded" : "default";
    return { name, cents, color: colorOf(name), state, valueText: format(cents) };
  }).sort((a, b) => (b.cents ?? 0) - (a.cents ?? 0));
}

export function tagOptions(items) {
  return [...new Set((items ?? []).flatMap(invoiceItemTagNames))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function weeklySpending(items) {
  const dates = (items ?? []).map((item) => transactionDateKey(item.transaction_date)).filter(Boolean).sort();
  if (dates.length === 0) return [];
  const start = new Date(`${dates[0]}T12:00:00`);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const end = new Date(`${dates.at(-1)}T12:00:00`);
  const buckets = [];
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 7)) {
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    buckets.push({ key, label: day.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), amount: 0, hasData: false });
  }
  for (const item of items ?? []) {
    const dateKey = transactionDateKey(item.transaction_date);
    if (!dateKey) continue;
    const date = new Date(`${dateKey}T12:00:00`);
    date.setDate(date.getDate() - (date.getDay() + 6) % 7);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const bucket = buckets.find((row) => row.key === key);
    const amount = amountOf(item.amount);
    if (!bucket || amount === null) continue;
    bucket.hasData = true;
    bucket.amount += item.modality === "refund" ? -amount : amount;
  }
  return buckets;
}

const UNCATEGORIZED = "uncategorized";

/**
 * Os filtros de "Lançamentos da fatura" como parâmetros de `GET /v1/transactions` (export e resumo; fincla-api#525).
 * A tela filtra no navegador sobre as linhas da fatura; o arquivo sai do servidor. Cada filtro da tela tem aqui o
 * parâmetro que devolve EXATAMENTE as mesmas linhas:
 * - fatura → `credit_card_id` + `invoice_id` (as linhas da fatura são os lançamentos com esse `invoice_id`);
 * - busca → `description` (a busca da tela olha só a descrição gravada, como a da API);
 * - período → `date_start`/`date_end` (a data da linha é a do lançamento, a mesma que a API compara);
 * - categoria → `category` pelo id da etiqueta de categoria (o `category_id` da fatura; o nome é só rótulo de tela);
 * - etiquetas → `tag_id` (os ids das etiquetas com esses nomes, tirados das próprias linhas) + `tag_match`;
 * - modalidade → `modality` (a mesma modalidade que a fatura informa em cada linha);
 * - valor → `value_min`/`value_max`, lidos na moeda da fatura como a tela lê (os valores gravados são positivos).
 *
 * Quando um filtro NÃO tem tradução exata, devolve `blocked` com o motivo em vez de mandar um recorte diferente
 * do que a tela mostra: linhas "Sem Categoria" (sem etiqueta de categoria) ou uma etiqueta com nome repetido no
 * modo "todas".
 */
export function invoiceExportFilter({ organizationId, cardId, invoiceId, items, search = "", cats = [], tags = [], tagMode = "any", modality = "all", from = "", to = "", valueMin = "", valueMax = "", valueCurrency = null }) {
  if (invoiceId == null) return { params: null, blocked: "Esta fatura ainda não tem lançamentos para exportar." };
  const params = { organization_id: organizationId, credit_card_id: cardId, invoice_id: [invoiceId] };
  const query = search.trim();
  if (query) params.description = query;
  if (from) params.date_start = from;
  if (to) params.date_end = to;
  if (cats.length) {
    if (cats.includes(UNCATEGORIZED)) return { params: null, blocked: "O filtro \"Sem Categoria\" ainda não pode ser exportado. Tire-o para exportar." };
    // Pelo id da etiqueta de categoria (o `category_id` da fatura), que a API casa exatamente (G3-2-01). O nome
    // que a fatura mostra é o rótulo de tela — tradução da semente ou nome personalizado — e a API não o conhece.
    params.category = cats.map(String);
  }
  if (tags.length) {
    const idsByName = new Map();
    for (const item of items ?? []) {
      for (const [type, values] of Object.entries(item.tags ?? {})) {
        if (type === "categoria") continue;
        for (const tag of values ?? []) {
          if (!tag?.name || !tag?.id) continue;
          if (!idsByName.has(tag.name)) idsByName.set(tag.name, new Set());
          idsByName.get(tag.name).add(String(tag.id));
        }
      }
    }
    const groups = tags.map((name) => [...(idsByName.get(name) ?? [])]);
    if (tagMode === "all" && groups.some((ids) => ids.length > 1)) {
      return { params: null, blocked: "Há etiquetas com o mesmo nome nesta fatura; no modo \"todas\" o arquivo não as separa. Ajuste o filtro de etiquetas para exportar." };
    }
    params.tag_id = [...new Set(groups.flat())];
    params.tag_match = tagMode === "all" ? "all" : "any";
    // Nenhuma linha carrega a etiqueta: a tela mostra zero linhas, e o pedido também tem de vir vazio.
    if (params.tag_id.length === 0) return { params: null, blocked: "Nenhum lançamento corresponde aos filtros." };
  }
  if (modality === "cash" || modality === "installment" || modality === "refund") params.modality = modality;
  const min = valueMin ? parseMoneyInputFor(valueMin, valueCurrency, parseMoneyInput) : null;
  const max = valueMax ? parseMoneyInputFor(valueMax, valueCurrency, parseMoneyInput) : null;
  if (min != null) params.value_min = min;
  if (max != null) params.value_max = max;
  return { params, blocked: null };
}

// ---------------------------------------------------------------------------------------------------------------------
// Extrato (FE-T07): os pedidos do recorte (D52–D55, N31, N34)
// ---------------------------------------------------------------------------------------------------------------------

/** `fc_kind` da URL como filtro da API. `recurring` e `refund` não têm `commitment_kind`. */
function kindParams(kind) {
  if (kind === "one_off" || kind === "installment") return { commitment_kind: kind };
  if (kind === "refund") return { type: "refund" };
  if (kind === "recurring") return { recurring: true };
  return {};
}

/**
 * O recorte base do Extrato: o cartão e a fatura (D52). Com texto na busca (N34) a busca ignora a fatura e olha todas, a não
 * ser que `restrictToInvoice` (atalho de "Mudou", FA.31). `description` só entra com texto.
 */
export function ledgerScope({ organizationId, cardId, invoiceId = null, search = "", restrictToInvoice = false, kind = null }) {
  const text = String(search ?? "").trim();
  const inInvoice = invoiceId != null && (!text || restrictToInvoice);
  return {
    organization_id: organizationId,
    credit_card_id: cardId,
    ...(inInvoice ? { invoice_id: invoiceId } : {}),
    ...(text ? { description: text } : {}),
    ...kindParams(kind),
  };
}

/** Categoria clicada (N35): o id da categoria do catálogo. */
export const withCategory = (params, categoryId) => (categoryId ? { ...params, category: String(categoryId) } : params);

/** Semana clicada (N35/N31): só compras avulsas dentro das datas dela (as parcelas ficam fora das semanas). */
export const withWeek = (params, week) => (week ? { ...params, date_start: week.from, date_end: week.to, commitment_kind: "one_off" } : params);

/** Pedido das barras de Saídas por semana (N31): UMA fatura, só compras avulsas, sem o filtro de semana. */
export const weeksScope = (params) => ({ ...params, commitment_kind: "one_off", include_breakdown: true });

const FC_KEYS = { invoice: "fc_inv", category: "fc_lcat", query: "fc_q", kind: "fc_kind", week: "fc_wk", row: "fc_row" };
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * O que a URL do Extrato diz ao abrir (atalhos das outras abas): a fatura (`fc_inv` "YYYY-MM"), a categoria (`fc_lcat`), a busca
 * (`fc_q`), o tipo (`fc_kind`), a semana (`fc_wk` "A..B") e a linha destacada (`fc_row`). `source` = objeto de busca ou texto
 * "?a=b". Valor inválido vira `null` (a tela abre sem ele, nunca com um recorte inventado).
 */
export function readLedgerSearch(source) {
  const params = typeof source === "string" ? new URLSearchParams(source) : null;
  const get = (key) => { const value = params ? params.get(key) : source?.[key]; return value == null || value === "" ? null : String(value); };
  const inv = /^(\d{4})-(\d{2})$/.exec(get(FC_KEYS.invoice) ?? "");
  const wk = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(get(FC_KEYS.week) ?? "");
  const kind = get(FC_KEYS.kind);
  return {
    invoice: inv && Number(inv[2]) >= 1 && Number(inv[2]) <= 12 ? { year: Number(inv[1]), month: Number(inv[2]) } : null,
    categoryId: get(FC_KEYS.category),
    query: get(FC_KEYS.query) ?? "",
    kind: ["one_off", "installment", "recurring", "refund"].includes(kind) ? kind : null,
    week: wk && YMD.test(wk[1]) && YMD.test(wk[2]) && wk[1] <= wk[2] ? { from: wk[1], to: wk[2] } : null,
    row: get(FC_KEYS.row),
  };
}
