import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET, colorTone } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { addMonths, fmtCents, monthShort, toCents } from "../cards/model/format.js";

const SPARK_W = 96;
const SPARK_H = 28;

/**
 * O que a linha diz ao lado das barras (Owner 05/12): fato, não palavra. O valor da categoria nesta fatura e a variação contra a
 * fatura anterior. Substitui os rótulos "sobe · volta · estável · parcela fixa" (FA.47), que comparavam com a média dos 4 meses
 * mais antigos: diziam "sobe" numa categoria que caiu em relação ao mês passado e não tinham palavra para queda (linhas em branco).
 *   - fatura anterior desconhecida (null) → só o valor;
 *   - anterior 0 e esta > 0 → "nova" (nunca apareceu nos meses conhecidos) ou "não teve em {mês}" (já teve antes);
 *   - variação abaixo de 1% → "igual a {mês}";
 *   - senão "↑ N% vs {mês}" / "↓ N% vs {mês}" (N inteiro).
 */
export function trendDelta(values, prevMonth) {
  if (!Array.isArray(values) || values.length < 2) return null;
  const now = values[values.length - 1];
  const prev = values[values.length - 2];
  if (now == null || prev == null) return null;
  const mon = monthShort(prevMonth);
  if (prev === 0) {
    if (!(now > 0)) return null;
    // "nova" só quando nunca apareceu nos meses conhecidos; se já teve antes e só faltou na anterior, diz isso.
    return values.slice(0, -1).some((v) => v > 0) ? `não teve em ${mon}` : "nova";
  }
  const pct = Math.round(((now - prev) / prev) * 100);
  if (pct === 0) return `igual a ${mon}`;
  return `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}% vs ${mon}`;
}

/**
 * D48: uma linha por categoria da fatura escolhida, com os 6 meses que terminam nela. Mês sem fatura = null (desconhecido);
 * fatura sem a categoria = 0 conhecido. Sem nenhum dos 6 meses no histórico, o bloco some (lista vazia).
 * `history` = `monthly_data` cru (`category_breakdown` por NOME, em reais); `categories` = [{ id, name, color }].
 */
export function trendRows({ history, categories, selected, currency = null }) {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(selected, i - 5));
  const rows = months.map((m) => (history ?? []).find((r) => r.year === m.year && r.month === m.month) ?? null);
  if (rows.every((r) => r == null || r.category_breakdown == null)) return [];
  return (categories ?? []).map((cat) => {
    const values = rows.map((r) => (r?.category_breakdown == null ? null : toCents(r.category_breakdown[cat.name]) ?? 0));
    const now = values[5];
    return {
      id: cat.id ?? null, name: cat.name, color: cat.color ?? null, values,
      amount: now == null || !currency ? null : fmtCents(now, currency),
      delta: trendDelta(values, months[4].month),
    };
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
  // O nome quebra em até 2 linhas (nada de "Impostos e …"); o valor e a variação ficam numa coluna à direita.
  return (
    <button type="button" data-testid="trend-row" onClick={onOpen}
      style={{ display: "flex", alignItems: "center", gap: SPACE[10], width: "100%", minHeight: compact ? TOUCH_TARGET : 36, boxSizing: "border-box", padding: `${SPACE[6]}px 0`, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer", textAlign: "left" }}>
      <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: row.color ?? T.categoryNeutral, flexShrink: 0 }} />
      <span data-testid="trend-name" style={{ ...TYPE.support, color: T.ink, flex: 1, minWidth: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{row.name}</span>
      <Spark values={row.values} color={row.color} />
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", width: 92, flexShrink: 0, textAlign: "right" }}>{/* tokens-ok: coluna do valor e da variação (cabe "R$ 10.000,00") */}
        <b data-testid="trend-amount" style={{ ...TYPE.chipValue, color: T.ink, whiteSpace: "nowrap" }}>{row.amount ?? ""}</b>
        {row.delta ? <span data-testid="trend-delta" style={{ ...TYPE.note, color: T.inkMid, whiteSpace: "nowrap" }}>{row.delta}</span> : null}
      </span>
    </button>
  );
}
