/**
 * Modelo puro da aba "Visão geral" do relatório do cliente (RF.1b, S3), fiel à
 * referência de design (`consultor/cons-relatorio.jsx`). Sem React nem tokens —
 * decide rótulos/valores/faixas; o componente formata cores via tokens.
 *
 * Fontes reais (org do cliente): a carteira (`useConsultantClients`) dá o saldo;
 * `GET /financial-health/score` dá renda/poupança/comprometimento/reserva/score;
 * `GET /analytics/by-category` alimenta o donut "para onde vai o dinheiro"; `goals`
 * as barras de metas. Blocos de IA/alertas/notas/próximos-passos são Trilha B (stub).
 *
 * Faixas: `income_commitment`/`savings_rate` são razões 0..1 (× 100 → %);
 * `emergency_fund_months` em meses; `score` 0..100.
 */

import { DEBT_PCT_INCOMPLETE_HINT, fmtDebtPct, fmtMoney0, fmtPct, isDebtPctIncomplete } from "./consultantFormat";
import { categoryLabelPtForTag } from "../../data/categoryLabels.js";

const clamp = (v) => Math.max(0, Math.min(100, v));

/** Rótulo PT-BR da faixa de risco de fluxo de caixa. */
export function cashFlowRiskLabel(risk) {
  if (risk === "low") return "Risco baixo";
  if (risk === "high") return "Risco alto";
  return "Risco médio";
}

/**
 * Os 4 KPIs do topo do Overview (Saldo atual, Renda mensal, Taxa de poupança,
 * Comprometimento). `client` = item da carteira (saldo); `health` = payload de
 * saúde. `tone` é semântico ("ink"|"green"|"amber"|"red") — o componente mapeia.
 *
 * Saldo e renda saem na moeda base do cliente (`client.currency`): a carteira a
 * rotula, e `/financial-health/score` calcula a renda nessa mesma base (#314).
 */
export function overviewKpis({ client, health } = {}) {
  const balance = Number(client?.balance) || 0;
  const income = Number(health?.avg_income) || 0;
  const savingsPct = (Number(health?.savings_rate) || 0) * 100;
  const commitmentPct = (Number(health?.income_commitment) || 0) * 100;
  const currency = client?.currency ?? null;
  // BE D6: `debt_pct_complete === false` = alguma dívida ficou fora da conta; o número é um piso.
  const incomplete = isDebtPctIncomplete(client);
  return [
    { key: "balance", label: "Saldo atual", value: fmtMoney0(balance, currency), tone: balance >= 0 ? "ink" : "red", sub: balance < 0 ? "negativo no mês" : "disponível" },
    { key: "income", label: "Renda mensal", value: fmtMoney0(income, currency), tone: "ink", sub: "média mensal" },
    { key: "savings", label: "Taxa de poupança", value: fmtPct(savingsPct), tone: savingsPct >= 15 ? "green" : savingsPct >= 0 ? "amber" : "red", sub: "da renda líquida" },
    { key: "commitment", label: "Comprometimento", value: fmtDebtPct(commitmentPct, !incomplete), hint: incomplete ? DEBT_PCT_INCOMPLETE_HINT : undefined, tone: commitmentPct <= 30 ? "green" : commitmentPct <= 50 ? "amber" : "red", sub: "da renda com dívidas" },
  ];
}

/** Cor semântica de uma barra de fator/meta pelo valor 0..100. */
export function factorTone(v) {
  return v >= 65 ? "green" : v >= 40 ? "amber" : "red";
}

/**
 * Os 4 fatores do "Diagnóstico de saúde" (barras 0..100 + hint), derivados do
 * payload de saúde. Maior = melhor em todos.
 */
/**
 * Meses de reserva, ou `null` quando a conta não existe.
 *
 * `emergency_fund_months` vem `null` do backend quando não houve despesa no período:
 * a razão reserva ÷ despesa é INDEFINIDA (fincla-api#114). Antes vinha 99 como
 * sentinela e a tela imprimia "99 meses". `Number(null) || 0` seria trocar um
 * absurdo por outro — zero afirma "sem reserva nenhuma", o oposto do que aconteceu.
 *
 * Aceita string além de número de propósito: dinheiro nesta API às vezes chega
 * serializado como `"1.9"` (`Decimal` no Pydantic), e a inconsistência está aberta
 * em fincla-api#112. Um gate por tipo classificaria `"1.9"` como "sem despesas",
 * que é justamente o erro que este código existe para não cometer.
 */
export function mesesDeReserva(health) {
  const bruto = health?.emergency_fund_months;
  if (typeof bruto === "number") return Number.isFinite(bruto) ? bruto : null;
  if (typeof bruto === "string" && bruto.trim() !== "") {
    const n = Number(bruto);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function diagnosisFactors(health) {
  if (!health) return [];
  const commitmentRatio = Number(health.income_commitment) || 0;
  const savingsRatio = Number(health.savings_rate) || 0;
  const months = mesesDeReserva(health);
  const score = Number(health.score) || 0;

  const reserve = months === null ? null : clamp((months / 6) * 100);
  const commitment = clamp(100 - commitmentRatio * 100);
  const savings = clamp(savingsRatio * 100 * 3 + 18);
  const consistency = clamp(score);

  return [
    // Sem base de cálculo o fator não tem valor: `v: null` para a UI mostrar o
    // estado próprio em vez de uma barra vazia que se lê como "péssimo".
    { key: "reserve", label: "Reserva de emergência", v: reserve === null ? null : Math.round(reserve), hint: reserve === null ? "sem despesas no período" : reserve < 40 ? "abaixo do ideal" : "saudável" },
    { key: "commitment", label: "Comprometimento de renda", v: Math.round(commitment), hint: commitmentRatio > 0.5 ? "renda muito comprometida" : "sob controle" },
    { key: "savings", label: "Taxa de poupança", v: Math.round(savings), hint: savingsRatio * 100 < 10 ? "poupa pouco" : "bom ritmo" },
    { key: "consistency", label: "Consistência mensal", v: Math.round(consistency), hint: consistency >= 60 ? "estável" : "requer atenção" },
  ];
}

const DONUT_FALLBACK = ["#0F0F0D", "#2563EB", "#7C3AED", "#D97706", "#059669", "#DC2626", "#9CA3AF"];

/**
 * Segmentos do donut "para onde vai o dinheiro" a partir de `by-category`
 * (`CategoryDataPoint[]`). Usa a cor da tag quando houver, senão uma paleta de
 * fallback estável por posição. Retorna também `total`. Ordena do maior p/ menor.
 *
 * `tag_name` vem cru do seed (`Food & Groceries`...) — traduz via
 * `categoryLabelPtForTag` antes de exibir.
 */
export function categorySegments(categories) {
  const list = Array.isArray(categories) ? categories : [];
  const sorted = [...list].sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0));
  const total = sorted.reduce((s, c) => s + (Number(c.total) || 0), 0);
  const segments = sorted.map((c, i) => ({
    label: c.tag_name ? categoryLabelPtForTag(c) : "Sem categoria",
    value: Number(c.total) || 0,
    color: c.tag_color || DONUT_FALLBACK[i % DONUT_FALLBACK.length],
    pct: total > 0 ? Math.round(((Number(c.total) || 0) / total) * 100) : 0,
  }));
  return { segments, total };
}

/** Resumo de metas (on-track/total + progresso médio) do payload de saúde. */
export function overviewGoalsSummary(health) {
  return {
    onTrack: Number(health?.goals_on_track) || 0,
    total: Number(health?.goals_total) || 0,
    progress: Math.round(Number(health?.goal_progress_avg) || 0),
  };
}

const MONTH_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Série mensal de "Evolução do patrimônio" a partir de `/analytics/monthly-evolution`
 * (`months`: `{ year, month, total_income, total_expenses, balance }[]`) — reusa o
 * shape do `CashFlowChart` (barras receita/despesa + linha de saldo) para o cliente.
 */
export function selectClientEvolutionSeries(months, limit = 12) {
  const list = Array.isArray(months) ? months : [];
  /* `Number(null) || 0` virava ZERO, e um mês sem cotação aparecia como uma
     barra rente ao eixo — afirmando que o cliente não teve receita nem gasto
     naquele mês, quando o que houve foi não conseguir converter as moedas dele
     (#170). Aqui a ausência vira `null`, e o Recharts deixa a lacuna: um buraco
     na série diz "não sabemos", uma barra zerada diz "foi zero". */
  const numero = (v) => {
    if (v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return list.slice(-limit).map((m) => {
    const abbr = MONTH_ABBR[(Number(m?.month) || 1) - 1] ?? "";
    const yy = m?.year != null ? `/${String(m.year).slice(-2)}` : "";
    return {
      month: `${abbr}${yy}`,
      income: numero(m?.total_income),
      expenses: numero(m?.total_expenses),
      balance: numero(m?.balance),
    };
  });
}
