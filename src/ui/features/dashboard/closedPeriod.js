/**
 * Período passado (#381, decisão 14): regras puras de como o topo e o card falam de um período
 * ENCERRADO. Datas locais ("YYYY-MM-DD"), "hoje" recebido de fora; nada de rede nem de React.
 */
import { parseLocalYmd, toIsoLocalDate } from "./dashboardDateRange.js";

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const pad2 = (n) => String(n).padStart(2, "0");

/** `dd/mm`, com `/aa` quando pedido. */
function dayMonth(ymd, withYear) {
  const d = parseLocalYmd(ymd);
  if (!d) return "";
  const base = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
  return withYear ? `${base}/${String(d.getFullYear()).slice(-2)}` : base;
}

/** Do dia 1 ao último dia de UM mês. */
function isWholeMonth(range) {
  const s = parseLocalYmd(range.start);
  if (!s || s.getDate() !== 1) return false;
  return range.end === toIsoLocalDate(new Date(s.getFullYear(), s.getMonth() + 1, 0));
}

/** "Outubro" (mês inteiro; "Outubro de 2025" noutro ano) ou "12/09 – 30/09" (qualquer outro intervalo). */
export function closedPeriodName(range, todayYmd) {
  if (isWholeMonth(range)) {
    const s = parseLocalYmd(range.start);
    const name = MONTH_NAMES[s.getMonth()];
    return range.start.slice(0, 4) === todayYmd.slice(0, 4) ? name : `${name} de ${s.getFullYear()}`;
  }
  const otherYear = range.start.slice(0, 4) !== range.end.slice(0, 4) || range.end.slice(0, 4) !== todayYmd.slice(0, 4);
  return `${dayMonth(range.start, otherYear)} – ${dayMonth(range.end, otherYear)}`;
}

/** Etiqueta do card no lugar do veredito. */
export function closedPeriodChipLabel(range) {
  return isWholeMonth(range) ? "Mês encerrado" : "Período encerrado";
}

/** O dia do saldo: "31/10" (com o ano de 2 dígitos quando não é o de hoje). */
export function closedBalanceCaptionDate(ymd, todayYmd) {
  return dayMonth(ymd, ymd.slice(0, 4) !== todayYmd.slice(0, 4));
}

/**
 * Frase do topo de um período encerrado: o resumo de como ele fechou, sem ação.
 *  - com renda no perfil: "Outubro fechou com R$ 613 a menos / a mais que o previsto.";
 *  - sem renda (ou sem régua): "Outubro fechou com resultado de R$ 613,00.";
 *  - sem lançamentos ou sem totais: `null` (não há texto aprovado; nunca um zero inventado).
 * `strongTone` é o tom do RITMO do negrito (`null` = sem ritmo, vale o tom do card).
 *
 * @param {{ range: {start: string, end: string}, today: string, pace: {diff: number} | null, paceTone: string | null, result: number | null, noActivity?: boolean, fmt: { whole: (v: number) => string, signed: (v: number) => string } }} input
 */
export function closedPeriodStatement({ range, today, pace, paceTone, result, noActivity = false, fmt }) {
  if (noActivity) return null;
  const otherYear = range.start.slice(0, 4) !== range.end.slice(0, 4) || range.end.slice(0, 4) !== today.slice(0, 4);
  const subject = isWholeMonth(range)
    ? closedPeriodName(range, today)
    : `O período de ${dayMonth(range.start, otherYear)} a ${dayMonth(range.end, otherYear)}`;
  const head = { text: `${subject} fechou`, strong: true };
  const diff = pace ? Math.round(pace.diff) : 0;
  if (pace && diff !== 0) {
    return {
      id: "closed-period",
      level: "good",
      strongTone: paceTone ?? null,
      segments: [head, { text: ` com ${fmt.whole(diff)} a ${diff < 0 ? "menos" : "mais"} que o previsto.` }],
      action: null,
    };
  }
  if (typeof result !== "number" || !Number.isFinite(result)) return null;
  return {
    id: "closed-period",
    level: "good",
    strongTone: null,
    segments: [head, { text: ` com resultado de ${fmt.signed(result)}.` }],
    action: null,
  };
}
