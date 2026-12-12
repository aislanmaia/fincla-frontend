import React from "react";

import { SIZE, T, colorTone } from "../../tokens";
import { ModernDonut } from "../../components/charts/ModernDonut.jsx";

export const OTHERS_KEY = "others";
/* Cinza CLARO, só de "Outras": o neutro cheio (#6B7280) é cor de categoria de verdade (Moradia o usa; categoria sem cor cai nele). */
export const OTHERS_COLOR = colorTone(T.categoryNeutral, "light");

/**
 * Agrupa as categorias da fatura em Top N + "Outras" (TI.52). Cada grupo vira UMA fatia e UMA linha
 * da legenda — nenhuma fatia fica sem nome. Categoria sem valor não ocupa fatia nem entra na soma.
 */
export function groupTopWithOthers(categories, topN = 3) {
  const known = categories.filter((c) => c.totalCents != null && c.totalCents > 0);
  const sum = known.reduce((a, c) => a + c.totalCents, 0);
  if (sum <= 0) return { groups: [], sum: 0 };
  const share = (cents) => Math.round((cents / sum) * 100);
  const single = (c, i) => ({ key: `cat-${c.id ?? i}`, name: c.name, color: c.color ?? T.categoryNeutral, totalCents: c.totalCents, percent: c.percent ?? share(c.totalCents), members: null });
  if (known.length <= topN + 1) return { groups: known.map(single), sum };
  const rest = known.slice(topN);
  const restCents = rest.reduce((a, c) => a + c.totalCents, 0);
  const groups = known.slice(0, topN).map(single);
  groups.push({
    key: OTHERS_KEY, name: "Outras", color: OTHERS_COLOR, totalCents: restCents, percent: share(restCents),
    members: rest.map((c, i) => ({ key: `other-${c.id ?? i}`, name: c.name, color: c.color ?? T.categoryNeutral, totalCents: c.totalCents, percent: share(c.totalCents) })),
  });
  return { groups, sum };
}

/**
 * Rosca da composição da fatura: anel arredondado, total centralizado no miolo (vira nome/valor/% da fatia
 * ao apontar). `SIZE.donut` de lado. Sem categorias, o anel é um aro vazio.
 */
export function CompositionDonut({ groups, sum, centerText, activeKey = null, onActiveChange, onSliceClick, fmt }) {
  let offset = 0;
  const arcs = sum > 0 ? groups.map((g) => {
    const fraction = g.totalCents / sum;
    const arc = { key: g.key, color: g.color, fraction, offset };
    offset += fraction;
    return arc;
  }) : [];
  const active = activeKey ? groups.find((g) => g.key === activeKey) : null;
  return (
    <ModernDonut
      arcs={arcs}
      size={SIZE.donut}
      activeKey={activeKey}
      onActiveChange={onActiveChange}
      onSliceClick={onSliceClick}
      defaultLabel="Total"
      defaultValue={centerText}
      activeLabel={active?.name ?? null}
      activeValue={active ? fmt(active.totalCents) : null}
      activeSub={active ? `${active.percent}%` : null}
      activeColor={active?.color ?? null}
      ariaLabel={`Composição da fatura: ${centerText}`}
    />
  );
}
