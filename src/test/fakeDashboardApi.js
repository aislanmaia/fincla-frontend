import { http, HttpResponse, delay } from "msw";

/**
 * API dublada da Visão Geral (MSW): a tela é montada com o hook de dados REAL e só a
 * rede é falsa — como nos testes do hub de cartões. Os corpos têm a forma do contrato
 * (`docs/FRONTEND_API_GUIDE.md`); o que a tela deriva (ritmo, categorias, débitos) sai
 * do código de produção, não de um dublê dele.
 *
 * Tudo em `state` é mutável: um teste pode trocar a resposta no meio (ex.: a recarga da
 * projeção falha). `null` = o endpoint responde 503; `undefined` = o padrão abaixo.
 */

/** Relógio dos testes: 15/04/2026 — o período padrão ("este mês") é abril inteiro. */
export const FAKE_TODAY = new Date(2026, 3, 15, 10, 0, 0);

export const DEFAULT_PERIOD = { start_date: "2026-04-01", end_date: "2026-04-30" };

export function defaultSummary() {
  return {
    total_income: 1000,
    total_expenses: 400,
    balance: 600,
    total_transactions: 2,
    recurring_in_period: { total_expense: 50, total_income: 0, period: DEFAULT_PERIOD },
  };
}

export function balanceSummary(total, extra = {}) {
  return {
    as_of: "2026-04-15T12:00:00",
    total_available: total,
    total_all: total,
    account_count: 1,
    by_type: [],
    ...extra,
  };
}

const unavailable = () => HttpResponse.json({ detail: "fora do ar" }, { status: 503 });

/**
 * @param {object} [overrides]
 * @param {string} [overrides.baseCurrency]   moeda base da organização
 * @param {object|null} [overrides.summary]   `GET /transactions/summary` (`null` = fora do ar)
 * @param {object|null} [overrides.balanceSummary]   `GET /balances/summary` (padrão: fora do ar)
 * @param {object[]} [overrides.transactions] linhas de `GET /transactions`
 * @param {object[]} [overrides.categories]   `categories` de `GET /analytics/by-category` (período atual)
 * @param {object[]} [overrides.prevCategories]  idem, período anterior (base do "acima da média")
 * @param {object[]} [overrides.recurringSeries] `series` de `GET /recurring-series`
 * @param {object[]|null} [overrides.projection] `items` de `GET /recurring-series/projection`
 * @param {object|null} [overrides.reserved]  `GET /goals/reserved` (padrão: fora do ar)
 * @param {object[]} [overrides.accounts]     `GET /accounts`
 * @param {number} [overrides.orgDelayMs]     atraso da moeda base da organização
 * @param {number} [overrides.delayMs]        atraso dos endpoints do período (carregando)
 * @param {object} [overrides.consolidation]  `consolidation` do resumo (base e cotações)
 */
export function dashboardApi(overrides = {}) {
  const state = {
    baseCurrency: "BRL",
    summary: defaultSummary(),
    balanceSummary: null,
    transactions: [],
    categories: [],
    prevCategories: [],
    recurringSeries: [],
    projection: null,
    reserved: null,
    accounts: [],
    delayMs: 0,
    orgDelayMs: 0,
    ...overrides,
  };
  const calls = { projection: 0, summary: 0 };

  const handlers = [
    http.get("*/v1/organizations/:id", async ({ params }) => {
      if (state.orgDelayMs) await delay(state.orgDelayMs);
      return HttpResponse.json({ id: params.id, name: "Org", base_currency: state.baseCurrency });
    }),
    http.get("*/v1/transactions/summary", async () => {
      calls.summary += 1;
      if (state.delayMs) await delay(state.delayMs);
      if (state.summary === null) return unavailable();
      return HttpResponse.json(
        state.consolidation ? { ...state.summary, consolidation: state.consolidation } : state.summary,
      );
    }),
    http.get("*/v1/transactions", async () => {
      if (state.delayMs) await delay(state.delayMs);
      return HttpResponse.json({
        data: state.transactions,
        pagination: { page: 1, limit: 100, total: state.transactions.length, has_next: false },
      });
    }),
    http.get("*/v1/analytics/by-category", async ({ request }) => {
      if (state.delayMs) await delay(state.delayMs);
      // O período atual começa em abril; o anterior (março) alimenta o comparativo.
      const isPrev = new URL(request.url).searchParams.get("date_start") !== DEFAULT_PERIOD.start_date;
      return HttpResponse.json({
        categories: isPrev ? state.prevCategories : state.categories,
        ...(state.consolidation ? { consolidation: state.consolidation } : {}),
      });
    }),
    http.get("*/v1/recurring-series/projection", () => {
      calls.projection += 1;
      return state.projection === null ? unavailable() : HttpResponse.json({ items: state.projection });
    }),
    http.get("*/v1/recurring-series", async () => {
      if (state.delayMs) await delay(state.delayMs);
      return HttpResponse.json({
        series: state.recurringSeries,
        summary: { total_monthly_expense: 200, total_monthly_income: 0 },
      });
    }),
    http.get("*/v1/balances/summary", async () => {
      if (state.delayMs) await delay(state.delayMs);
      return state.balanceSummary === null ? unavailable() : HttpResponse.json(state.balanceSummary);
    }),
    http.get("*/v1/goals/reserved", () =>
      state.reserved === null ? unavailable() : HttpResponse.json(state.reserved),
    ),
    http.get("*/v1/accounts", () => HttpResponse.json(state.accounts)),
    // Saldo por conta etc.: fora do escopo — falham como a rede falharia.
    http.get("*", () => unavailable()),
  ];

  return { state, calls, handlers };
}

/** Linha de `GET /transactions` (despesa por padrão). */
export function apiTransaction({ id, description, value, type = "expense", date = "2026-04-10", currency, category, ...rest }) {
  return {
    id,
    description,
    type,
    value: currency ? { amount: String(value), currency } : value,
    date,
    status: "confirmed",
    recurring: false,
    ...(category ? { category } : {}),
    ...rest,
  };
}

/** Linha de `GET /recurring-series` que cai nos próximos 14 dias (relógio: FAKE_TODAY). */
export function apiSeries({ id, description, value, next_occurrence, currency, category = "Moradia" }) {
  return {
    id,
    description,
    type: "expense",
    is_active: true,
    value: currency ? { amount: String(value), currency } : value,
    next_occurrence,
    category,
    tags: [],
  };
}

/** Linha de `GET /analytics/by-category`. */
export function apiCategory({ id, name, total, color = "#EF4444" }) {
  return { tag_id: id, tag_name: name, tag_label: name, tag_color: color, total };
}

