import { fmtAbs, fmtSgn } from "../../formatters.js";
import { invoiceAlerts } from "./invoicesView.js";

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
const ABSENT = "—";
/** Com centavos (lançamentos). Ausência é "—", nunca zero. */
export const moneyText = (money) => (money && Number.isFinite(num(money)) ? fmtAbs(num(money), money.currency) : ABSENT);
/** Valor redondo ("R$ 516"): manchetes e números do detalhe. Moeda de 0 casas já sai redonda. */
export const moneyRound = (money) => (money && Number.isFinite(num(money)) ? fmtAbs(Math.round(num(money)), money.currency).replace(/,0+$/, "") : ABSENT);
const percentText = (value) => (Number.isFinite(value) ? `${Math.round(value)}%` : ABSENT);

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
      return [{ text: `${name} passou ` }, { text: moneyRound(alert.budget?.over_by), bold: true }, { text: " do limite" }];
    case "budget_near_limit":
      return [{ text: `${name} em ` }, { text: percentText(alert.budget?.usage_percent), bold: true }, { text: " do orçamento" }];
    case "category_above_average":
      return [{ text: `${name} subiu ` }, { text: percentText(alert.trend?.increase_percent), bold: true }];
    case "spending_above_income":
      return [{ text: "Gastos passaram " }, { text: moneyRound(alert.income?.over_by), bold: true }, { text: " da sua renda" }];
    case "no_income":
      return [{ text: "Nenhuma receita neste mês até agora" }];
    case "result_on_track": {
      const r = alert.result?.result;
      return [{ text: "Resultado do mês " }, { text: r && Number.isFinite(num(r)) ? fmtSgn(Math.round(num(r)), r.currency).replace(/,0+$/, "") : ABSENT, bold: true }];
    }
    case "categories_on_track": {
      const list = alert.on_track_categories;
      if (!Array.isArray(list)) return [{ text: "Categorias no nível de sempre" }];
      return [{ text: plural(list.length, "categoria", "categorias"), bold: true }, { text: " no nível de sempre" }];
    }
    case "invoice_due": {
      const { card_name: name, days_until_due: days } = alert.invoice;
      const when = days < 0 ? `venceu há ${plural(-days, "dia", "dias")}` : days === 0 ? "vence hoje" : `vence em ${plural(days, "dia", "dias")}`;
      return [{ text: `Fatura do ${name} ` }, { text: when, bold: true }];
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

/** "2 pontos em dia: resultado e 6 categorias": UMA linha para todo o "Em dia" do card. */
export function onTrackSummary(alerts) {
  const items = (alerts ?? []).filter((a) => a.level === "on_track");
  if (items.length === 0) return null;
  const names = items.map((a) => {
    if (a.type === "result_on_track") return "resultado";
    if (a.type === "categories_on_track") {
      return Array.isArray(a.on_track_categories) ? plural(a.on_track_categories.length, "categoria", "categorias") : "categorias";
    }
    return "";
  }).filter(Boolean);
  const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0] ?? "";
  return [
    { text: plural(items.length, "ponto", "pontos") + " em dia", bold: true },
    ...(joined ? [{ text: `: ${joined}` }] : []),
  ];
}

/** "+1 aviso de atenção": diz o nível do que ficou de fora do card. */
export function hiddenText(hiddenAlerts) {
  const n = hiddenAlerts.length;
  if (n === 0) return "";
  const levels = new Set(hiddenAlerts.map((a) => a.level));
  const noun = n === 1 ? "aviso" : "avisos";
  if (levels.size === 1 && levels.has("attention")) return `+${n} ${noun} de atenção`;
  if (levels.size === 1 && levels.has("urgent")) return `+${n} ${n === 1 ? "aviso urgente" : "avisos urgentes"}`;
  return `+${n} ${noun}`;
}

const RHYTHM_LEVEL = { green: "on_track", amber: "attention", red: "urgent" };

/**
 * A linha do ritmo ("Gastou R$ X a menos/mais que o previsto até hoje"), primeira da lista.
 * Vem do ritmo da tela (não do endpoint) e a etiqueta segue o TOM DO RITMO. Sem renda ou sem
 * valores, `null`: a linha não aparece.
 */
export function rhythmLine({ pace, spent, tone, totalsKnown, fmtAbs: fmt }) {
  if (!pace || !totalsKnown || !tone || !Number.isFinite(pace.diff) || !Number.isFinite(spent)) return null;
  // A diferença já arredondada por `periodRhythm`: a frase do topo, a cor e esta linha leem o mesmo número.
  const diff = pace.diff;
  return {
    level: RHYTHM_LEVEL[tone],
    parts: [
      { text: "Gastou " },
      { text: fmt(Math.abs(diff)), bold: true },
      { text: ` a ${diff <= 0 ? "menos" : "mais"} que o previsto até hoje` },
    ],
  };
}

/**
 * Acrescenta à resposta do servidor os avisos de fatura que vence (#374), montados no FE a partir
 * das faturas do card. Cada um entra antes do primeiro aviso do servidor do mesmo nível ou de nível
 * menos grave; a ordem do servidor não muda. Sem resposta, `null` (o card de avisos não existe sem ela).
 */
export function withInvoiceAlerts(response, entries, today) {
  if (!response) return response;
  const extra = invoiceAlerts(entries ?? [], today);
  if (extra.length === 0) return response;
  const rank = (a) => LEVEL_ORDER.indexOf(a.level);
  const alerts = [...(response.alerts ?? [])];
  const counts = response.counts ? { ...response.counts } : null;
  LEVEL_ORDER.forEach((level, r) => {
    const group = extra.filter((a) => a.level === level);
    if (group.length === 0) return;
    let at = alerts.findIndex((a) => rank(a) >= r);
    if (at < 0) at = alerts.length;
    alerts.splice(at, 0, ...group);
    if (counts) counts[level] = (counts[level] ?? 0) + group.length;
  });
  return { ...response, alerts, ...(counts ? { counts } : {}) };
}
