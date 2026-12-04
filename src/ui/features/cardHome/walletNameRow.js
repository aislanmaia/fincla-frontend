/**
 * Linha do nome da carteira (TI.23–TI.25), por REGRA: o nome é a única peça elástica; o final (••NNNN) e o selo nunca encolhem.
 * O final tem duas formas, sempre com os ÚLTIMOS dígitos ("••7710" e "••10"); a escolha vem de medidas, nunca de corte por overflow.
 */

/** As duas formas do final: inteira e curta (últimos 2 dígitos). `last4` vazio = sem final. */
export function lastForms(last4) {
  const digits = String(last4 ?? "").replace(/\D/g, "");
  if (!digits) return { full: "", short: "" };
  return { full: `••${digits}`, short: `••${digits.slice(-2)}` };
}

/**
 * Qual forma da linha cabe em `avail` px: a PRIMEIRA desta ordem de preferência (sem caso especial por tamanho de nome):
 * 1. "full": nome inteiro + "••7710";  2. "short": nome inteiro + "••10";  3. "none": nome inteiro, sem final;
 * 4. "short-ellipsis": nome com reticências + "••10";  5. "bare": nome com reticências, sem final (última segurança).
 * `gap` = espaço fixo entre as peças. Larguras em px; `sealW` 0 = sem selo.
 */
export function pickLastForm({ avail, nameW, fullW, shortW, sealW = 0, gap }) {
  const seal = sealW > 0 ? gap + sealW : 0;
  if (nameW + gap + fullW + seal <= avail) return "full";
  if (nameW + gap + shortW + seal <= avail) return "short";
  if (nameW + seal <= avail) return "none";
  if (gap + shortW + seal <= avail) return "short-ellipsis";
  return "bare";
}

/**
 * Onde fica a linha "compra hoje → fatura de …" do cartão da FRENTE (Owner 04/12: nunca com reticências): "beside" = sob o nome, na coluna
 * da esquerda (ao lado da etiqueta e do valor), se a frase INTEIRA cabe em `colW`; senão "below" = na sua própria linha abaixo da faixa,
 * com a largura toda da arte. `colW` ainda não medida (`null`) = "beside" (a frase inteira, sem corte, como antes de medir).
 */
export function pickMetaPlacement({ colW, metaW }) {
  if (colW == null || !(metaW > 0)) return "beside";
  return metaW <= colW ? "beside" : "below";
}

/**
 * Cabeçalho da fatura em foco no celular (04/12): o título "Fatura de {mês}" nunca é cortado. A etiqueta fica ao lado dele na mesma linha se
 * título + espaço + etiqueta cabem em `rowW`; senão desce para a própria linha abaixo do título. Sem medida (`rowW` null) = ao lado.
 */
export function pickPillPlacement({ rowW, titleW, pillW, gap }) {
  if (rowW == null || !(pillW > 0)) return "beside";
  return titleW + gap + pillW <= rowW ? "beside" : "below";
}

/** Largura em px de `text` na fonte `font` (canvas); sem canvas (jsdom), estimativa conservadora por caractere. */
let canvas = null;
export function measureText(text, font) {
  const t = String(text ?? "");
  try {
    if (typeof document !== "undefined") {
      canvas = canvas ?? document.createElement("canvas");
      const ctx = canvas.getContext?.("2d");
      if (ctx) { ctx.font = font; const w = ctx.measureText(t).width; if (w > 0) return Math.ceil(w); }
    }
  } catch { /* cai na estimativa */ }
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 14);
  return Math.ceil(t.length * size * 0.62);
}
