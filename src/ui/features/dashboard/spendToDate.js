/**
 * "Gasto do mês até hoje": UMA regra para a tela inteira (ritmo, frase do topo, barra "da sua renda",
 * gráfico, previsão do detalhe e "Entrou/Saiu/Resultado"), a mesma dos avisos do servidor:
 * lançamentos com data <= hoje (data LOCAL), líquidos de estorno. O que está datado depois de hoje
 * (parcela de cartão, conta agendada) nunca entra num número "até hoje".
 *
 * Sem rede, relógio nem React: tudo entra por parâmetro.
 */

/**
 * O recorte "do início do período até hoje", ou `null` quando o período inteiro já é "até hoje"
 * (já encerrado) ou ainda não começou: aí o resumo do período é o próprio número.
 * @param {{ start?: string, end?: string } | null} range  datas AAAA-MM-DD
 * @param {string} todayYmd  hoje, data local AAAA-MM-DD
 * @returns {{ start: string, end: string } | null}
 */
export function upToTodayRange(range, todayYmd) {
  if (!range?.start || !range?.end || !todayYmd) return null;
  // AAAA-MM-DD compara certo como texto.
  return range.start <= todayYmd && todayYmd < range.end ? { start: range.start, end: todayYmd } : null;
}

/**
 * Despesa LÍQUIDA de um resumo: bruto menos estornos, nunca abaixo de zero.
 * `null` quando o servidor não mandou o total (duas moedas sem cotação): ausência não vira zero.
 */
export function netSpent(summary) {
  const gross = summary?.total_expenses;
  if (typeof gross !== "number" || !Number.isFinite(gross)) return null;
  const refunds = Number(summary?.total_refunds);
  return Math.max(0, gross - (Number.isFinite(refunds) && refunds > 0 ? refunds : 0));
}
