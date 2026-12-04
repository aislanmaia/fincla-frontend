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
 * Qual forma do final entra na linha de `avail` px: "full" se o nome cabe INTEIRO com o final inteiro (e o selo, se houver);
 * senão "short" (o nome passa a ceder com reticências); "none" só se nem a forma curta cabe ao lado do selo.
 * `gap` = espaço fixo entre as peças. Larguras em px; `sealW` 0 = sem selo.
 */
export function pickLastForm({ avail, nameW, fullW, shortW, sealW = 0, gap }) {
  const seal = sealW > 0 ? gap + sealW : 0;
  if (nameW + gap + fullW + seal <= avail) return "full";
  if (gap + shortW + seal <= avail) return "short";
  return "none";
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
