/**
 * Regras puras do seletor de período (#370): estado do período (encerrado ou em andamento),
 * texto do selo, datas de cada atalho, setas ‹ › e rodapé do Personalizado.
 *
 * Tudo em datas de calendário LOCAL (`YYYY-MM-DD`), com "hoje" recebido de fora (nunca
 * `toISOString()`). Os atalhos continuam com a janela de DADOS de `rangeForDashboardPreset`
 * (o ritmo precisa do mês inteiro); aqui só se calcula o que a pessoa VÊ: o intervalo cortado em hoje.
 */
import {
  DASHBOARD_PERIOD_PRESETS,
  addLocalDays,
  daysInclusive,
  parseLocalYmd,
  rangeForDashboardPreset,
  toIsoLocalDate,
} from "./dashboardDateRange.js";

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const pad2 = (n) => String(n).padStart(2, "0");

/** "em andamento" quando o intervalo alcança hoje; "encerrado" quando termina antes. */
export function periodState(range, todayYmd) {
  return range.end >= todayYmd ? "em andamento" : "encerrado";
}

/** `dd/mm`, com `/aa` quando pedido. */
function dayMonth(ymd, withYear) {
  const d = parseLocalYmd(ymd);
  if (!d) return "";
  const base = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
  return withYear ? `${base}/${String(d.getFullYear()).slice(-2)}` : base;
}

/**
 * "01/11 – 28/11". O ano (2 dígitos) aparece no início quando ele cai noutro ano que o fim
 * ("01/12/25 – 28/11") e nos dois extremos quando o fim não é do ano de hoje.
 */
export function formatPeriodDates(range, todayYmd) {
  const sy = range.start.slice(0, 4);
  const ey = range.end.slice(0, 4);
  const endOutsideThisYear = ey !== todayYmd.slice(0, 4);
  return `${dayMonth(range.start, sy !== ey || endOutsideThisYear)} – ${dayMonth(range.end, endOutsideThisYear)}`;
}

/** Selo: "01/10 – 31/10 · encerrado". */
export function formatPeriodBadge(range, todayYmd) {
  return `${formatPeriodDates(range, todayYmd)} · ${periodState(range, todayYmd)}`;
}

/** Intervalo que a pessoa vê para um atalho: a janela de dados cortada em hoje. */
export function presetDisplayRange(presetId, todayYmd) {
  const anchor = parseLocalYmd(todayYmd);
  const r = rangeForDashboardPreset(presetId, anchor);
  return { start: r.start, end: r.end > todayYmd ? todayYmd : r.end };
}

function lastDayOfMonth(ymd) {
  const d = parseLocalYmd(ymd);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

/** Mês inteiro: do dia 1 ao último dia — ou ao dia de hoje, no mês corrente cortado. */
function isWholeMonth(range, todayYmd) {
  const s = parseLocalYmd(range.start);
  if (!s || s.getDate() !== 1) return false;
  const last = toIsoLocalDate(lastDayOfMonth(range.start));
  if (range.end === last) return true;
  return range.end === todayYmd && range.start.slice(0, 7) === todayYmd.slice(0, 7);
}

function monthRange(year, monthIndex, todayYmd) {
  const start = toIsoLocalDate(new Date(year, monthIndex, 1));
  const last = toIsoLocalDate(new Date(year, monthIndex + 1, 0));
  return { start, end: last > todayYmd ? todayYmd : last };
}

/**
 * Período vizinho do mesmo tamanho (`dir` = -1 anterior, 1 seguinte), ou `null` quando o
 * seguinte começaria depois de hoje. Mês inteiro anda de mês em mês; qualquer outro
 * intervalo anda a mesma quantidade de dias corridos; o que passar de hoje é cortado em hoje.
 */
export function shiftPeriod(range, dir, todayYmd) {
  const s = parseLocalYmd(range.start);
  const e = parseLocalYmd(range.end);
  if (!s || !e) return null;
  if (isWholeMonth(range, todayYmd)) {
    const next = monthRange(s.getFullYear(), s.getMonth() + dir, todayYmd);
    return next.start > todayYmd ? null : next;
  }
  const len = daysInclusive(s, e);
  if (dir < 0) {
    const prevEnd = addLocalDays(s, -1);
    return { start: toIsoLocalDate(addLocalDays(prevEnd, -(len - 1))), end: toIsoLocalDate(prevEnd) };
  }
  const nextStart = addLocalDays(e, 1);
  if (toIsoLocalDate(nextStart) > todayYmd) return null;
  const nextEnd = toIsoLocalDate(addLocalDays(nextStart, len - 1));
  return { start: toIsoLocalDate(nextStart), end: nextEnd > todayYmd ? todayYmd : nextEnd };
}

export function canShiftPeriod(range, dir, todayYmd) {
  return shiftPeriod(range, dir, todayYmd) !== null;
}

/**
 * Rótulo do gatilho. Atalho: o nome dele. Personalizado: o nome do mês quando o intervalo
 * é um mês inteiro ("Setembro"; o mês corrente cortado em hoje conta, "Novembro"), senão
 * "Período…". Com `todayYmd`, mês de outro ano leva o ano.
 */
export function periodLabelFor(presetId, range, todayYmd) {
  if (presetId !== "personalizado") {
    return DASHBOARD_PERIOD_PRESETS.find((p) => p.id === presetId)?.label ?? "Período…";
  }
  const s = parseLocalYmd(range.start);
  const cutToday = Boolean(todayYmd) && isWholeMonth(range, todayYmd);
  if (s && s.getDate() === 1 && (range.end === toIsoLocalDate(lastDayOfMonth(range.start)) || cutToday)) {
    const name = MONTH_NAMES[s.getMonth()];
    return todayYmd && range.start.slice(0, 4) !== todayYmd.slice(0, 4)
      ? `${name} de ${s.getFullYear()}`
      : name;
  }
  return "Período…";
}

/**
 * Escolher pelas setas sempre dá um intervalo livre ("Este mês" só existe como atalho escolhido).
 * Chegar ao mês corrente (cortado em hoje) vale como o mês INTEIRO: grava-se o último dia do mês,
 * e o corte em hoje fica só no que se mostra; amanhã o mesmo registro já vai até o novo hoje e a
 * consulta é a mesma do atalho "Este mês".
 */
export function selectionForRange(range, todayYmd) {
  const thisMonthStart = `${todayYmd.slice(0, 7)}-01`;
  if (range.start === thisMonthStart && range.end === todayYmd) {
    return { presetId: "personalizado", start: range.start, end: toIsoLocalDate(lastDayOfMonth(range.start)) };
  }
  return { presetId: "personalizado", start: range.start, end: range.end };
}

/** Rodapé do Personalizado: "19 dias · encerrado · saldo em 30/09". */
export function periodFooterText(range, todayYmd) {
  const s = parseLocalYmd(range.start);
  const e = parseLocalYmd(range.end);
  if (!s || !e) return "";
  const n = daysInclusive(s, e);
  const state = periodState(range, todayYmd);
  const balanceDay = state === "encerrado" ? `saldo em ${dayMonth(range.end, false)}` : "saldo de hoje";
  return `${n} ${n === 1 ? "dia" : "dias"} · ${state} · ${balanceDay}`;
}
