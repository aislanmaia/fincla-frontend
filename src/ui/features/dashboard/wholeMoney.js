/**
 * O dinheiro "redondo" da Visão Geral ("R$ 2.464", "−R$ 3") escrito de UM jeito só: o centavo arredondado para o real
 * com meio PARA LONGE do zero (2,5 → 3 e −2,5 → −3), nunca para cima como o `Math.round` do JS (−2,5 → −2). Assim o
 * mesmo resultado aparece igual na frase do topo, nos avisos, no detalhe e no balão do gráfico.
 */

/** Arredonda para o real, meio para longe do zero; nunca devolve −0. */
export function roundWhole(value) {
  const rounded = Math.round(Math.abs(value));
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/** `fmt(valor)` do número já redondo, sem o ",00" do fim. `fmt` é o formatador de dinheiro da tela (com ou sem sinal). */
export function wholeText(fmt, value) {
  return fmt(roundWhole(value)).replace(/[,.]0+$/, "");
}
