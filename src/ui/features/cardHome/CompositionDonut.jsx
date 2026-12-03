import React from "react";

import { SIZE, T } from "../../tokens";
import { MONEY_SIZES } from "../../typography";

/** Fatias do anel em graus a partir de `percentage` (BE) ou do total; categoria sem número não ocupa fatia. */
export function donutStops(categories) {
  const known = categories.filter((c) => c.totalCents != null && c.totalCents > 0);
  const sum = known.reduce((a, c) => a + c.totalCents, 0);
  if (sum <= 0) return null;
  let acc = 0;
  return known.map((c) => {
    const from = (acc / sum) * 360;
    acc += c.totalCents;
    return `${c.color ?? T.categoryNeutral} ${from}deg ${(acc / sum) * 360}deg`;
  });
}

/**
 * Rosca da composição da fatura (TI.52): `SIZE.donut` 132, miolo `T.surface` com inset 22 e o total no centro (`MONEY_SIZES.row`).
 * Anel nas cores das categorias; sem categorias o anel é `T.border` vazio.
 */
const ROUND = "50%"; // tokens-ok: círculo da rosca (TI.52)

export function CompositionDonut({ categories, centerText }) {
  const stops = donutStops(categories);
  return (
    <div role="img" aria-label={`Composição da fatura: ${centerText}`} style={{ position: "relative", flex: "none", width: SIZE.donut, height: SIZE.donut, borderRadius: ROUND, background: stops ? `conic-gradient(${stops.join(", ")})` : T.border }}>
      <div style={{ position: "absolute", inset: SIZE.donutRing, borderRadius: ROUND, background: T.surface, display: "flex", alignItems: "center", justifyContent: "center", ...MONEY_SIZES.row, color: T.ink }}>{centerText}</div>
    </div>
  );
}
