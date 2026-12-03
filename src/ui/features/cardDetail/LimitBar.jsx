import { BAR_H, RADIUS, SPACE, T, colorTone } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { fmtCents } from "../cards/model/format.js";
import { limitConferirDetail, limitState, usageComposition, usagePercent } from "../cards/model/limit.js";

const pct = (part, whole) => (whole > 0 ? (part / whole) * 100 : 0);

/**
 * FA.13–FA.16 (N4–N8): a 3ª métrica, "Limite usado agora". O número vem do CARTÃO (`used_limit`), nunca do % da fatura
 * (`limit_usage_percent`). Barra de 2 segmentos (o lançado, as parcelas futuras); estourado = 100% âmbar, nunca vermelho.
 * `openCents`/`overdueCents`/`futureCents` alimentam só a frase de composição, que só aparece se fecha em centavos com `used_limit`.
 */
export function limitMetric({ card, openCents, overdueCents = [], futureCents, openIsSelected = false, oldestClosed = null }) {
  const s = limitState(card);
  const base = { state: s.state, label: "Limite usado agora", title: null, percentText: null, attention: false, line: null, segments: [], dot: false, detail: null, action: null, barTone: null };
  if (s.state === "sem-limite") return { ...base, line: "Limite não informado", action: "Informar limite" };
  if (s.state === "desconhecido") return { ...base, title: "Limite: —", line: "Limite: —" };
  if (s.state === "conferir") {
    return { ...base, title: "Limite: conferir", dot: true, segments: [{ kind: "over", percent: 100 }], barTone: "amber", detail: limitConferirDetail(s, { oldestClosed }) };
  }
  const p = usagePercent(s);
  const future = futureCents != null && futureCents >= 0 && futureCents <= s.usedCents ? futureCents : null;
  const segments = future == null
    ? [{ kind: "now", percent: pct(s.usedCents, s.limitCents) }]
    : [{ kind: "now", percent: pct(s.usedCents - future, s.limitCents) }, { kind: "future", percent: pct(future, s.limitCents) }];
  let line = `livre ${fmtCents(s.freeCents, s.currency)} de ${fmtCents(s.limitCents, s.currency)}`;
  const composition = future == null ? null : usageComposition({ usedCents: s.usedCents, overdueCents, openCents, futureCents: future, currency: s.currency });
  if (composition) {
    if (overdueCents.length === 0 && openIsSelected) line += ` · esta fatura ${fmtCents(openCents, s.currency)} + parcelas futuras ${fmtCents(future, s.currency)}`;
    else if (overdueCents.length > 0) line += ` · ${composition.text}`;
  }
  return { ...base, percentText: `${p.percent}%`, attention: p.attention, line, segments, barTone: "card" };
}

/** A barra do limite (FA.15): trilho `T.grayLight`, segmento 1 na cor do cartão, 2 em tom claro; estourado = âmbar. */
export function LimitBar({ segments, color, tone }) {
  if (!segments?.length) return null;
  const paint = (seg) => (tone === "amber" || seg.kind === "over" ? T.amber : seg.kind === "future" ? colorTone(color, "light") : color ?? T.categoryNeutral);
  return (
    <div data-testid="limit-bar" aria-hidden="true" style={{ display: "flex", height: BAR_H.invoice, borderRadius: RADIUS.pill, overflow: "hidden", background: T.grayLight, marginTop: SPACE[4] }}>
      {segments.map((seg) => <div key={seg.kind} data-segment={seg.kind} style={{ width: `${Math.min(100, seg.percent)}%`, background: paint(seg) }} />)}
    </div>
  );
}
