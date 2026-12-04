/**
 * Rótulos de eixo que nunca se sobrepõem (BUG-05). Funções puras: a largura do texto é uma estimativa conservadora
 * (`CHAR_EM` × corpo × nº de caracteres); quem chama passa a largura real da coluna medida.
 * Dinheiro nunca passa por aqui: só rótulos de eixo (datas, meses). O valor de cada barra segue no botão (aria-label).
 */
export const CHAR_EM = 0.6;
export const textWidth = (text, fontSize) => String(text ?? "").length * fontSize * CHAR_EM;

/**
 * `items` = [{ full, short?, keep?, top? }] (uma por coluna); `slot` = largura de cada coluna em px (`null` = não medido: tudo inteiro).
 * 1) todos cabem inteiros → inteiros; 2) todos cabem abreviados (`short`) → abreviados; 3) senão rareia: mostra de k em k colunas
 * (k = colunas que o maior rótulo ocupa), sempre mantendo as `keep` (escolhida, em curso) e tirando quem as encosta.
 * Devolve um texto ou `null` (rótulo omitido) por coluna.
 */
export function fitAxisLabels(items, slot, fontSize) {
  if (!(slot > 0)) return items.map((i) => i.full);
  const fits = (texts) => texts.every((t) => textWidth(t, fontSize) <= slot);
  if (fits(items.map((i) => i.full))) return items.map((i) => i.full);
  const short = items.map((i) => i.short ?? i.full);
  if (fits(short)) return short;
  const widest = Math.max(...short.map((t) => textWidth(t, fontSize)));
  const k = Math.max(2, Math.ceil(widest / slot));
  const shown = [];
  // Prioridade: `top` (a semana em curso: NUNCA cortada) > `keep` (a escolhida: perde o rótulo se não couber com a em curso) > o resto.
  items.forEach((item, index) => { if (item.top) shown.push(index); });
  items.forEach((item, index) => { if (item.keep && !item.top && shown.every((s) => Math.abs(s - index) >= k)) shown.push(index); });
  items.forEach((item, index) => { if (!item.keep && shown.every((s) => Math.abs(s - index) >= k) && index % k === 0) shown.push(index); });
  return short.map((t, index) => (shown.includes(index) ? t : null));
}

const overlaps = (a, b, gap) => a.from < b.to + gap && b.from < a.to + gap;

/**
 * Eixo X da "Velocidade de gasto" (unidades do viewBox): "dd/mm" do início à esquerda, "dd/mm" do fim à direita e
 * "hoje · dd/mm" sob o ponto de hoje. "Hoje" tem prioridade sobre os extremos (D3, BUG-05): tenta a frase inteira centrada, inteira
 * acabando no ponto, "hoje" centrado, "hoje" acabando no ponto, nos dois casos também começando nele, e fica com a primeira forma que não esconde nenhum extremo; se todas
 * encostam, fica com a que esconde MENOS (empate: a mais completa) e some só o extremo que ela cobre — o outro continua.
 * `minX`: o "hoje" não sai do começo do desenho. `gap`: folga mínima entre rótulos, na mesma unidade.
 * Devolve `{ today: { text, anchor } | null, start: boolean, end: boolean }`.
 */
export function paceAxisLabels({ startX, endX, todayX = null, startText, endText, todayText = null, todayShort = "hoje", fontSize, gap = 0, minX = -Infinity }) {
  if (todayX == null || todayText == null) return { today: null, start: true, end: true };
  const start = { from: startX, to: startX + textWidth(startText, fontSize) };
  const end = { from: endX - textWidth(endText, fontSize), to: endX };
  // Ordem de preferência; "começando no ponto" só existe na metade esquerda do eixo, para quando as outras saem do começo do desenho.
  const options = [[todayText, "middle"], [todayText, "end"], [todayText, "start"], [todayShort, "middle"], [todayShort, "end"], [todayShort, "start"]];
  const box = (text, anchor) => {
    const w = textWidth(text, fontSize);
    if (anchor === "start") return { from: todayX, to: todayX + w };
    return anchor === "middle" ? { from: todayX - w / 2, to: todayX + w / 2 } : { from: todayX - w, to: todayX };
  };
  const score = ([text, anchor], order) => {
    const b = box(text, anchor);
    // Começando no ponto, o texto cola no início: exige a folga de um espaço, senão "02/12hoje · 04/12" lê como uma palavra só.
    const hidesStart = overlaps(b, start, anchor === "start" ? Math.max(gap, fontSize / 2) : gap);
    const hidesEnd = overlaps(b, end, gap);
    return { text, anchor, order, inside: b.from >= minX && (anchor !== "start" || todayX <= (startX + endX) / 2), hidden: Number(hidesStart) + Number(hidesEnd), hidesStart, hidesEnd };
  };
  const scored = options.map(score).filter((o) => o.inside);
  const best = [...scored].sort((a, b) => a.hidden - b.hidden || a.order - b.order)[0];
  return { today: { text: best.text, anchor: best.anchor }, start: !best.hidesStart, end: !best.hidesEnd };
}
