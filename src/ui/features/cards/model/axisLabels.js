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
 * "hoje · dd/mm" sob o ponto de hoje. Quando "hoje" encosta num dos extremos: tenta a frase inteira centrada, inteira acabando
 * no ponto, "hoje" centrado, "hoje" acabando no ponto; se nada cabe, o rótulo do fim sai (a data de hoje vale mais).
 * Devolve `{ today: { text, anchor } | null, end: boolean }`.
 */
export function paceAxisLabels({ startX, endX, todayX = null, startText, endText, todayText = null, todayShort = "hoje", fontSize, gap = 0 }) {
  if (todayX == null || todayText == null) return { today: null, end: true };
  const start = { from: startX, to: startX + textWidth(startText, fontSize) };
  const end = { from: endX - textWidth(endText, fontSize), to: endX };
  const options = [[todayText, "middle"], [todayText, "end"], [todayShort, "middle"], [todayShort, "end"]];
  const box = (text, anchor) => {
    const w = textWidth(text, fontSize);
    return anchor === "middle" ? { from: todayX - w / 2, to: todayX + w / 2 } : { from: todayX - w, to: todayX };
  };
  const ok = (b, against) => against.every((other) => !overlaps(b, other, gap));
  const clear = options.find(([text, anchor]) => ok(box(text, anchor), [start, end]));
  if (clear) return { today: { text: clear[0], anchor: clear[1] }, end: true };
  const withoutEnd = options.find(([text, anchor]) => ok(box(text, anchor), [start]));
  return { today: { text: (withoutEnd ?? options[2])[0], anchor: (withoutEnd ?? options[2])[1] }, end: false };
}
