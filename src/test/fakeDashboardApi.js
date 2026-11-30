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
 * @param {object} [overrides.summaryUpTo]   `GET /transactions/summary` do recorte início → hoje (`date_end` = 15/04): o gasto ATÉ HOJE; padrão = o do período
 * @param {object|null} [overrides.balanceSummary]   `GET /balances/summary` (padrão: fora do ar)
 * @param {object[]} [overrides.transactions] linhas de `GET /transactions`
 * @param {object[]} [overrides.categories]   `categories` de `GET /analytics/by-category` (período atual)
 * @param {object[]} [overrides.prevCategories]  idem, período anterior (base do "acima da média")
 * @param {object[]} [overrides.recurringSeries] `series` de `GET /recurring-series`
 * @param {object[]|null} [overrides.projection] `items` de `GET /recurring-series/projection`
 * @param {object|null} [overrides.reserved]  `GET /goals/reserved` (padrão: fora do ar)
 * @param {object[]} [overrides.accounts]     `GET /accounts`
 * @param {object|null} [overrides.orgBalances] `GET /balances` (saldo por conta; padrão: fora do ar)
 * @param {object[]} [overrides.alerts]       `alerts` de `GET /overview/alerts` (padrão: nenhum)
 * @param {object|null} [overrides.monthResult] `month_result` de `GET /overview/alerts` (resultado do mês na base; padrão null)
 * @param {object|Function|null} [overrides.budgets] `GET /budgets`: o corpo, ou `(today) => corpo` (mês de referência); padrão: fora do ar
 * @param {number|null} [overrides.highestBudgetUsage] `highest_budget_usage_percent` (padrão null: sem orçamentos)
 * @param {number} [overrides.incomeToday]    `total_income` do resumo de UM dia (a receita de hoje; padrão 0)
 * @param {Object<string, Object<string, object>>} [overrides.closedInvoices] fatura por cartão e mês (`"2026-03"`) de `GET /credit-cards/:id/invoices/:ano/:mês`
 * @param {object[]|null} [overrides.cards]  `GET /credit-cards` (`null` = fora do ar; lista vazia = a org não tem cartão)
 * @param {string[]} [overrides.failInvoicesFor] ids de cartão cujas faturas respondem 503 (falha de leitura por cartão)
 * @param {Object<string, object|null>} [overrides.invoices] fatura atual por id do cartão (`null` = sem fatura)
 * @param {number} [overrides.orgDelayMs]     atraso da moeda base da organização
 * @param {number} [overrides.delayMs]        atraso dos endpoints do período (carregando)
 * @param {Promise} [overrides.gate]          promessa que segura TODAS as respostas até ser resolvida (carregamento adiado, sem relógio)
 * @param {Object<string, Promise>} [overrides.gates] idem por endpoint: summary, transactions, categories, recurring,
 *   balance, alerts, org, accounts, cards, reserved (o teste resolve cada uma quando quiser)
 * @param {Object<string, object>} [overrides.summaryByStart] resumo por `date_start` (troca de período)
 * @param {object} [overrides.balanceAt]      `GET /balances/summary?at_date=…`: mapa data → resumo (ou `"fail"`); data fora do mapa = fora do ar
 * @param {number} [overrides.balanceAtDelayMs] atraso do saldo numa data
 * @param {Promise} [overrides.balanceAtGate] segura o saldo numa data até o teste resolver a promessa (sem atraso fixo)
 * @param {object} [overrides.orgBalancesAt]  `GET /balances?at_date=…` (saldo por conta num dia): mapa data → corpo (ou `"fail"`); data fora do mapa = fora do ar
 * @param {number} [overrides.orgBalancesAtDelayMs] atraso do saldo por conta numa data
 * @param {"fail"|number} [overrides.alertsMode] `/overview/alerts`: `"fail"` = 500; número = atraso em ms
 * @param {object} [overrides.consolidation]  `consolidation` do resumo (base e cotações)
 * @param {object} [overrides.categoriesConsolidation]  `consolidation` de `/analytics/by-category` (padrão: o mesmo do resumo)
 * @param {object} [overrides.alertsExtra]    campos extras do corpo de `GET /overview/alerts`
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
    orgBalances: null,
    alerts: [],
    highestBudgetUsage: null,
    monthResult: null,
    budgets: null,
    incomeToday: 0,
    cards: [],
    invoices: {},
    closedInvoices: {},
    delayMs: 0,
    orgDelayMs: 0,
    balanceAt: {},
    balanceAtDelayMs: 0,
    orgBalancesAt: {},
    orgBalancesAtDelayMs: 0,
    alertsMode: null,
    ...overrides,
  };
  const calls = { summaryRanges: [], summaryUpTo: 0, projection: 0, projectionParams: [], summary: 0, transactions: 0, byCategory: 0, recurring: 0, balance: 0, alerts: [], budgets: [], cardsList: 0, markPaid: [], paidDates: [], unmarkPaid: [], balanceAt: [], orgBalancesAt: [] };

  /** Segura a resposta enquanto o teste não resolver `gate` (todas) ou `gates[nome]` (a deste endpoint). */
  const hold = async (name) => {
    if (state.gate) await state.gate;
    if (state.gates?.[name]) await state.gates[name];
  };

  const handlers = [
    http.get("*/v1/organizations/:id", async ({ params }) => {
      await hold("org");
      if (state.orgDelayMs) await delay(state.orgDelayMs);
      return HttpResponse.json({ id: params.id, name: "Org", base_currency: state.baseCurrency });
    }),
    http.get("*/v1/transactions/summary", async ({ request }) => {
      const q = new URL(request.url).searchParams;
      // Resumo de UM dia (a receita de hoje que escolhe a frase do topo): não é o do período.
      if (q.get("date_start") && q.get("date_start") === q.get("date_end")) {
        return HttpResponse.json({
          total_income: state.incomeToday,
          total_expenses: 0,
          total_refunds: 0,
          balance: state.incomeToday,
          total_transactions: state.incomeToday > 0 ? 1 : 0,
        });
      }
      calls.summaryRanges.push([q.get("date_start"), q.get("date_end")]);
      // O resumo do recorte "início → hoje" (`spendToDate.js`): o padrão é o mesmo corpo do período.
      if (q.get("date_end") === "2026-04-15" && state.summaryUpTo) {
        calls.summaryUpTo += 1;
        await hold("summary");
        return HttpResponse.json(state.consolidation ? { ...state.summaryUpTo, consolidation: state.consolidation } : state.summaryUpTo);
      }
      calls.summary += 1;
      await hold("summary");
      if (state.delayMs) await delay(state.delayMs);
      if (state.summary === null) return unavailable();
      const body = state.summaryByStart?.[q.get("date_start")] ?? state.summary;
      return HttpResponse.json(state.consolidation ? { ...body, consolidation: state.consolidation } : body);
    }),
    http.get("*/v1/transactions", async () => {
      calls.transactions += 1;
      await hold("transactions");
      if (state.transactions === null) return unavailable();
      if (state.delayMs) await delay(state.delayMs);
      return HttpResponse.json({
        data: state.transactions,
        pagination: { page: 1, limit: 100, total: state.transactions.length, has_next: false },
      });
    }),
    http.get("*/v1/analytics/by-category", async ({ request }) => {
      calls.byCategory += 1;
      await hold("categories");
      if (state.categories === null) return unavailable();
      if (state.delayMs) await delay(state.delayMs);
      // O período atual começa em abril; o anterior (março) alimenta o comparativo.
      const isPrev = new URL(request.url).searchParams.get("date_start") !== DEFAULT_PERIOD.start_date;
      return HttpResponse.json({
        categories: isPrev ? state.prevCategories : state.categories,
        ...(state.categoriesConsolidation ?? state.consolidation ? { consolidation: state.categoriesConsolidation ?? state.consolidation } : {}),
      });
    }),
    http.get("*/v1/recurring-series/projection", ({ request }) => {
      calls.projection += 1;
      calls.projectionParams.push(Object.fromEntries(new URL(request.url).searchParams));
      return state.projection === null ? unavailable() : HttpResponse.json({ items: state.projection });
    }),
    http.get("*/v1/recurring-series", async () => {
      calls.recurring += 1;
      await hold("recurring");
      if (state.delayMs) await delay(state.delayMs);
      return HttpResponse.json({
        series: state.recurringSeries,
        summary: { total_monthly_expense: 200, total_monthly_income: 0 },
      });
    }),
    http.get("*/v1/balances/summary", async ({ request }) => {
      const at = new URL(request.url).searchParams.get("at_date");
      if (at) {
        calls.balanceAt.push(at);
        if (state.balanceAtGate) await state.balanceAtGate;
        if (state.balanceAtDelayMs) await delay(state.balanceAtDelayMs);
        const found = state.balanceAt[at];
        return !found || found === "fail" ? unavailable() : HttpResponse.json(found);
      }
      calls.balance += 1;
      await hold("balance");
      if (state.delayMs) await delay(state.delayMs);
      return state.balanceSummary === null ? unavailable() : HttpResponse.json(state.balanceSummary);
    }),
    http.get("*/v1/balances", async ({ request }) => {
      await hold("accounts");
      const at = new URL(request.url).searchParams.get("at_date");
      if (at) {
        calls.orgBalancesAt.push(at);
        if (state.orgBalancesAtDelayMs) await delay(state.orgBalancesAtDelayMs);
        const found = state.orgBalancesAt[at];
        return !found || found === "fail" ? unavailable() : HttpResponse.json(found);
      }
      return state.orgBalances === null ? unavailable() : HttpResponse.json(state.orgBalances);
    }),
    http.get("*/v1/overview/alerts", async ({ request }) => {
      await hold("alerts");
      const query = Object.fromEntries(new URL(request.url).searchParams);
      calls.alerts.push(query);
      if (state.alertsMode === "fail") return HttpResponse.json({ detail: "erro" }, { status: 500 });
      if (typeof state.alertsMode === "number") await delay(state.alertsMode);
      // "Hoje" vem do `today` enviado (data local): o mês, o fim dele e os dias que restam (sem contar hoje).
      const today = query.today ?? "2026-04-15";
      const [y, m, d] = today.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const ym = `${y}-${String(m).padStart(2, "0")}`;
      // Como o servidor: sem nenhuma receita do dia 1 até hoje, o aviso `no_income` (a fonte única de "não entrou receita").
      const incomeSoFar = (state.summaryUpTo ?? state.summary)?.total_income;
      const alerts = (state.noIncomeAlert !== false && incomeSoFar === 0 && !state.alerts.some((a) => a.type === "no_income"))
        ? [...state.alerts, apiNoIncomeAlert()]
        : state.alerts;
      return HttpResponse.json({
        organization_id: "org",
        as_of_date: today,
        period_start: `${ym}-01`,
        period_end: `${ym}-${String(lastDay).padStart(2, "0")}`,
        days_remaining: lastDay - d,
        alerts,
        counts: {
          urgent: alerts.filter((a) => a.level === "urgent").length,
          attention: alerts.filter((a) => a.level === "attention").length,
          on_track: alerts.filter((a) => a.level === "on_track").length,
        },
        highest_budget_usage_percent: state.highestBudgetUsage,
        month_result: state.monthResult,
        // Campos extras do contrato (ex.: `consolidation`, `month_result_by_currency` da API multi-moeda).
        ...(state.alertsExtra ?? {}),
      });
    }),
    http.get("*/v1/budgets", ({ request }) => {
      const today = new URL(request.url).searchParams.get("today");
      calls.budgets.push(today);
      if (state.budgets === null) return unavailable();
      return HttpResponse.json(typeof state.budgets === "function" ? state.budgets(today) : state.budgets);
    }),
    http.get("*/v1/credit-cards/:id/invoices/current", ({ params }) =>
      state.failInvoicesFor?.includes(params.id) ? unavailable() : HttpResponse.json(state.invoices[params.id] ?? null),
    ),
    http.get("*/v1/credit-cards/:id/invoices/:year/:month", ({ params }) =>
      state.failInvoicesFor?.includes(params.id) ? unavailable() : HttpResponse.json(state.closedInvoices[params.id]?.[`${params.year}-${String(params.month).padStart(2, "0")}`] ?? null),
    ),
    http.patch("*/v1/credit-cards/:id/invoices/:year/:month/mark-paid", async ({ params, request }) => {
      calls.markPaid.push({ cardId: params.id, year: params.year, month: params.month });
      const body = await request.json().catch(() => ({}));
      calls.paidDates.push(body?.paid_date ?? null);
      return HttpResponse.json({ status: "paid", paid_date: body?.paid_date ?? null });
    }),
    http.patch("*/v1/credit-cards/:id/invoices/:year/:month/unmark-paid", ({ params }) => {
      calls.unmarkPaid.push({ cardId: params.id, year: params.year, month: params.month });
      return HttpResponse.json({ status: "closed", paid_date: null });
    }),
    http.get("*/v1/credit-cards", async () => {
      calls.cardsList += 1;
      await hold("cards");
      return state.cards === null ? unavailable() : HttpResponse.json(state.cards);
    }),
    http.get("*/v1/goals/reserved", async () => {
      await hold("reserved");
      return state.reserved === null ? unavailable() : HttpResponse.json(state.reserved);
    }),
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


/** Aviso `budget_near_limit` no formato do contrato (`GET /v1/overview/alerts`). */
export function apiBudgetNearLimit({ name = "Lazer", usage = 86, daysRemaining = 10 } = {}) {
  const money = (amount) => ({ amount: amount.toFixed(2), currency: "BRL" });
  return {
    id: `budget_near_limit:${name}:BRL`,
    level: "attention",
    type: "budget_near_limit",
    category: { tag_id: `tag-${name}`, name, color: "#4C9F70" },
    budget: {
      limit: money(600),
      spent: money((600 * usage) / 100),
      remaining: money(600 - (600 * usage) / 100),
      over_by: null,
      usage_percent: usage,
      days_remaining: daysRemaining,
      // 84 ÷ 10 dias que faltam (hoje não conta): R$ 8,40 por dia.
      per_day: money(8.4),
      average: null,
      transaction_count: 5,
      result_without_overage: null,
    },
  };
}

/** Aviso `no_income` no formato do contrato ("Nenhuma receita neste mês até agora"). */
export function apiNoIncomeAlert() {
  return { id: "no_income", level: "attention", type: "no_income", category: null, budget: null, trend: null, income: null, result: null, on_track_categories: [], on_track_baseline_months: [], largest_transactions: [] };
}

/** Conta de `GET /balances` (saldo por conta, com a moeda dobrada para dentro do valor). */
export function apiAccountBalance({ id, name, balance, currency = "BRL", type = "checking", include = true }) {
  return {
    account_id: id,
    name,
    type,
    initial_balance: { amount: "0.00", currency },
    balance: { amount: String(balance), currency },
    include_in_total: include,
  };
}
