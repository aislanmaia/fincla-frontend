import { fmtAbs, fmtSgn } from "../../formatters.js";

/**
 * Apresentação dos avisos de hoje (`GET /v1/overview/alerts`, #376). Só texto e agrupamento:
 * as regras (quando um aviso existe, ordem, limites) moram no servidor — nunca reordene aqui.
 */

export const LEVEL_CHIP = { urgent: "Urgente", attention: "Atenção", on_track: "Bom" };
export const LEVEL_HEADING = { urgent: "Urgente", attention: "Atenção", on_track: "Em dia" };
export const LEVEL_ORDER = ["urgent", "attention", "on_track"];

/** Máximo de linhas no card; o resto vira "+N". */
export const CARD_MAX_LINES = 3;

const MONTHS_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const num = (money) => (money ? Number(money.amount) : null);
export const moneyText = (money) => (money ? fmtAbs(num(money), money.currency) : "—");

/** "2026-11-20" → { y, m, d } (sem `Date`: nada de fuso). */
function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
}

/** "hoje, 20/11" — a etiqueta dos avisos quando o período escolhido já terminou. */
export function todayLabel(asOfDate) {
  const p = parseYmd(asOfDate);
  if (!p) return "hoje";
  return `hoje, ${String(p.d).padStart(2, "0")}/${String(p.m).padStart(2, "0")}`;
}

export function monthName(asOfDate) {
  const p = parseYmd(asOfDate);
  return p ? MONTHS_LONG[p.m - 1] : "";
}

/** "2026-11-14T21:00:00" → "14 nov". */
export function shortDate(value) {
  const p = parseYmd(value);
  return p ? `${p.d} ${MONTHS_SHORT[p.m - 1]}` : "";
}

/** ["2026-08","2026-09","2026-10"] → "ago a out". */
export function baselineText(months) {
  if (!months?.length) return "";
  const names = months.map((m) => MONTHS_SHORT[Number(String(m).slice(5, 7)) - 1]).filter(Boolean);
  if (names.length === 0) return "";
  return names.length === 1 ? names[0] : `${names[0]} a ${names[names.length - 1]}`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * A frase do aviso em pedaços: `bold` marca o número que importa.
 * @returns {{ text: string, bold?: boolean }[]}
 */
export function alertHeadline(alert) {
  const name = alert.category?.name ?? "";
  switch (alert.type) {
    case "budget_exceeded":
      return [{ text: `${name} passou ` }, { text: moneyText(alert.budget?.over_by), bold: true }, { text: " do limite" }];
    case "budget_near_limit":
      return [{ text: `${name} em ` }, { text: `${Math.round(alert.budget?.usage_percent ?? 0)}%`, bold: true }, { text: " do orçamento" }];
    case "category_above_average":
      return [{ text: `${name} subiu ` }, { text: `${Math.round(alert.trend?.increase_percent ?? 0)}%`, bold: true }];
    case "spending_above_income":
      return [{ text: "Gastos passaram " }, { text: moneyText(alert.income?.over_by), bold: true }, { text: " da sua renda" }];
    case "no_income":
      return [{ text: "Nenhuma receita neste mês até agora" }];
    case "result_on_track": {
      const r = alert.result?.result;
      return [{ text: "Resultado do mês " }, { text: r ? fmtSgn(num(r), r.currency) : "—", bold: true }];
    }
    case "categories_on_track": {
      const n = alert.on_track_categories?.length ?? 0;
      return [{ text: plural(n, "categoria", "categorias"), bold: true }, { text: " no nível de sempre" }];
    }
    default:
      return [{ text: "Aviso" }];
  }
}

export const headlineText = (alert) => alertHeadline(alert).map((p) => p.text).join("");

/** Quantos avisos pedem atenção de fato (Urgente + Atenção): o "Em dia" não conta. */
export function actionableAlerts(alerts) {
  return (alerts ?? []).filter((a) => a.level !== "on_track");
}

/** Sem Urgente nem Atenção: o card mostra o positivo. */
export function isAllClear(response) {
  const c = response?.counts;
  if (c) return c.urgent === 0 && c.attention === 0;
  return actionableAlerts(response?.alerts).length === 0;
}

/**
 * Linha positiva do card sem avisos. Só afirma "abaixo de 70%" quando o dado prova;
 * sem orçamentos (`null`) ou com uso entre 70% e o limite de atenção, fica o texto neutro.
 */
export function positiveText(response) {
  const highest = response?.highest_budget_usage_percent;
  if (typeof highest === "number" && highest < 70) return "Todos os orçamentos abaixo de 70%";
  return "Nada pede atenção hoje";
}

/** Grupos para a gaveta, na ordem em que o servidor mandou dentro de cada nível. */
export function groupByLevel(alerts) {
  return LEVEL_ORDER.map((level) => ({
    level,
    heading: LEVEL_HEADING[level],
    items: (alerts ?? []).filter((a) => a.level === level),
  })).filter((g) => g.items.length > 0);
}

/** Opções do `onNav("transactions", …)`: categoria (por id) e o período do aviso. */
export function transactionsNavOpts(response, categoryTagId) {
  return { filterCat: categoryTagId, txFrom: response.period_start, txTo: response.period_end };
}
