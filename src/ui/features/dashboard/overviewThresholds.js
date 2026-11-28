/**
 * Limites da Visão Geral num lugar só (épico #367): trocar um valor aqui muda a tela inteira.
 */

/**
 * Tom do ritmo, em PONTOS da renda mensal: a diferença (gasto acumulado − previsto até
 * hoje) ÷ renda mensal × 100. Verde até `greenUpTo`, âmbar até `amberUpTo`, vermelho além.
 * Experimento aprovado em 28/11. Lido a cada chamada de `rhythmTone`, de propósito.
 */
export const RHYTHM_TONE_LIMITS = { greenUpTo: 0, amberUpTo: 10 };

const num = (v) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Tom a partir dos PONTOS da renda mensal (`periodRhythm(...).points`).
 * @returns {"green" | "amber" | "red" | null} `null` = sem pontos para medir.
 */
export function rhythmToneFromPoints(points, limits = RHYTHM_TONE_LIMITS) {
  if (typeof points !== "number" || !Number.isFinite(points)) return null;
  if (points <= limits.greenUpTo) return "green";
  if (points <= limits.amberUpTo) return "amber";
  return "red";
}

/**
 * @returns {"green" | "amber" | "red" | null} `null` = sem como medir (renda ou valores ausentes).
 */
export function rhythmTone(spentToDate, expectedToDate, monthlyIncome, limits = RHYTHM_TONE_LIMITS) {
  const spent = num(spentToDate);
  const expected = num(expectedToDate);
  const income = num(monthlyIncome);
  if (spent === null || expected === null || income === null || income <= 0) return null;
  return rhythmToneFromPoints(((spent - expected) / income) * 100, limits);
}
