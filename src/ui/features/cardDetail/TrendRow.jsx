import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET, colorTone } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { addMonths, toCents } from "../cards/model/format.js";

const SPARK_W = 96;
const SPARK_H = 28;

/**
 * FA.47: "sobe" · "parcela fixa" · "volta" · "estável" a partir dos 6 totais da categoria (o último é o mês escolhido).
 * Algum mês desconhecido (null) ou nenhum padrão claro → `null` (a linha não afirma nada). Regra (a SPEC só dá os 4 rótulos):
 * fixa = os 4 últimos iguais e > 0; sobe = o mês acima de 1,5× a média dos 4 primeiros; volta = o mês anterior caiu abaixo de metade
 * dessa média e este voltou a ≥ 75%; estável = dentro de ±20% da média.
 */
export function trendLabel(values) {
  if (!Array.isArray(values) || values.length !== 6 || values.some((v) => v == null)) return null;
  const [a, b, c, d, prev, now] = values;
  if (c > 0 && c === d && d === prev && prev === now) return "parcela fixa";
  const base = (a + b + c + d) / 4;
  if (base === 0) return now > 0 ? "sobe" : null;
  if (now > base * 1.5) return "sobe";
  if (prev < base * 0.5 && now >= base * 0.75) return "volta";
  if (Math.abs(now - base) <= base * 0.2) return "estável";
  return null;
}

/**
 * D48: uma linha por categoria da fatura escolhida, com os 6 meses que terminam nela. Mês sem fatura = null (desconhecido);
 * fatura sem a categoria = 0 conhecido. Sem nenhum dos 6 meses no histórico, o bloco some (lista vazia).
 * `history` = `monthly_data` cru (`category_breakdown` por NOME, em reais); `categories` = [{ id, name, color }].
 */
export function trendRows({ history, categories, selected }) {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(selected, i - 5));
  const rows = months.map((m) => (history ?? []).find((r) => r.year === m.year && r.month === m.month) ?? null);
  if (rows.every((r) => r == null || r.category_breakdown == null)) return [];
  return (categories ?? []).map((cat) => {
    const values = rows.map((r) => (r?.category_breakdown == null ? null : toCents(r.category_breakdown[cat.name]) ?? 0));
    return { id: cat.id ?? null, name: cat.name, color: cat.color ?? null, values, label: trendLabel(values) };
  });
}

/** Mini-barras 96×28: o mês atual na cor da categoria, os anteriores em tom claro; mês desconhecido não desenha barra. */
function Spark({ values, color }) {
  const known = values.filter((v) => v != null);
  const max = Math.max(1, ...known);
  return (
    <span aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", gap: SPACE[4], width: SPARK_W, height: SPARK_H, flexShrink: 0 }}>
      {values.map((v, i) => (
        <i key={i} style={{ flex: 1, height: v == null || v <= 0 ? 0 : `${Math.max(8, (v / max) * 100)}%`, background: i === values.length - 1 ? color ?? T.categoryNeutral : colorTone(color, "light"), borderRadius: RADIUS.barTopXs }} />
      ))}
    </span>
  );
}

export function TrendRow({ row, onOpen, compact = false }) {
  return (
    <button type="button" data-testid="trend-row" onClick={onOpen}
      style={{ display: "flex", alignItems: "center", gap: SPACE[10], width: "100%", minHeight: compact ? TOUCH_TARGET : 36, boxSizing: "border-box", padding: 0, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer", textAlign: "left" }}>
      <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: row.color ?? T.categoryNeutral, flexShrink: 0 }} />
      <span style={{ ...TYPE.support, color: T.ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</span>
      <Spark values={row.values} color={row.color} />
      <b style={{ ...TYPE.chipValue, color: T.ink, width: 92, textAlign: "right", flexShrink: 0 }}>{row.label ?? ""}</b>{/* tokens-ok: coluna do rótulo da tendência (cabe "Parcela fixa") */}
    </button>
  );
}
