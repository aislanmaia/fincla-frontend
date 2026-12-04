import { RADIUS, SIZE, SPACE, T, colorTone } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { ListRow, RowGroup } from "../../components/RowGroup.jsx";
import { SkelBlock } from "../../components/Skeleton.jsx";
import { ABSENT, addMonths, compareInvoice, fmtCents, fmtPercent1, fmtSignedCents, plural, toCents } from "../cards/model/format.js";
import { alignPace, paceSummary } from "../invoiceDashboard/SpendingPace.jsx";
import { changeRows } from "../invoiceDashboard/InvoiceChanges.jsx";

/** Os 6 temas do resumo no celular, na ordem fixa da N64 (híbrido A). `id` é também o da folha que o tema abre. */
export const THEME_IDS = ["comparison", "limit", "pace", "changes", "categories", "installments"];
export const THEME_NAMES = {
  comparison: "Comparação", limit: "Limite usado agora", pace: "Ritmo do gasto", changes: "O que mudou", categories: "Categorias", installments: "Parcelas e estornos",
};

const signedPercent = (n) => {
  if (n == null || !Number.isFinite(Number(n))) return null;
  const rounded = Math.round(Number(n) * 10) / 10;
  return rounded === 0 ? "0,0%" : `${rounded < 0 ? "−" : "+"}${fmtPercent1(n)}%`; // variação zero: sem sinal, como no computador
};

/** N64 · Comparação: as 6 faturas que terminam na escolhida (fonte de D47); altura = valor ÷ máximo (mín. 10%). `null` se faltar dado. */
function comparisonMini({ invoices, selected }) {
  const upTo = (invoices ?? []).filter((i) => compareInvoice(i, selected) <= 0).sort(compareInvoice).slice(-6);
  const values = upTo.map((i) => i.totalCents);
  if (upTo.length < 2 || values.some((v) => v == null)) return null;
  const max = Math.max(...values);
  if (!(max > 0)) return null;
  return { kind: "bars", bars: values.map((v) => ({ heightPct: Math.max(10, Math.round((v / max) * 100)), last: false })).map((b, i, all) => ({ ...b, last: i === all.length - 1 })) };
}

/** N64 · Ritmo: 6 pontos iguais do ciclo até hoje (a última barra é hoje). */
function paceMini({ pace, summary }) {
  const current = (pace?.current ?? []).filter((p) => p.day <= summary.day);
  if (current.length === 0) return null;
  const values = current.map((p) => toCents(p.cumulative)).filter((v) => v != null);
  if (values.length === 0) return null;
  const count = Math.min(6, values.length);
  const picks = Array.from({ length: count }, (_, i) => values[Math.round((i * (values.length - 1)) / Math.max(1, count - 1))]);
  const max = Math.max(...picks);
  if (!(max > 0)) return null;
  return { kind: "bars", bars: picks.map((v, i) => ({ heightPct: Math.max(10, Math.round((v / max) * 100)), last: i === picks.length - 1 })) };
}

function changesCounts(changes) {
  const items = changes?.items ?? [];
  let added = 0; let removed = 0; let up = 0; let down = 0;
  for (const it of items) {
    if (it.change_type === "new") added += 1;
    else if (it.change_type === "removed") removed += 1;
    else if (it.change_type === "changed_value") { if ((toCents(it.change_amount) ?? 0) < 0) down += 1; else up += 1; }
  }
  return { added, removed, up, down, total: added + removed + up + down };
}

/**
 * N64: o modelo dos 6 temas. Cada tema devolve `{ id, name, meta, value, tone, strong, mini }`. Dado `null` → valor "—" e sem mini
 * (nunca 0). Fatura sem lançamento: só Comparação e Limite.
 * `limit` = `limitMetric(...)`; `budgetCount` = quantas categorias desta fatura têm orçamento (`null` = não sei).
 */
export function summaryThemes({ raw, history = null, invoices, selected, prevName, limit, budgetCount, today, closed, currency, color }) {
  const total = toCents(raw?.total_amount);
  const themes = [];

  // 1 · Comparação
  const change = raw?.month_over_month_change;
  const avg = raw?.six_month_average_change;
  const avgPart = avg == null || !Number.isFinite(Number(avg)) ? "" : ` · ${fmtPercent1(avg)}% ${Number(avg) >= 0 ? "acima" : "abaixo"} da média`;
  const cmpValue = signedPercent(change);
  themes.push({
    id: "comparison", name: THEME_NAMES.comparison, meta: `vs ${prevName}${avgPart}`, value: cmpValue ?? ABSENT, strong: true,
    tone: cmpValue == null || cmpValue === "0,0%" ? "plain" : Number(change) > 0 ? "up" : Number(change) < 0 ? "down" : "plain",
    mini: cmpValue == null ? null : comparisonMini({ invoices, selected }),
  });

  // 2 · Limite usado agora
  const state = limit?.state;
  const pct = Number.parseInt(limit?.percentText ?? "", 10);
  if (state === "ok") {
    themes.push({ id: "limit", name: THEME_NAMES.limit, meta: String(limit.line ?? "").split(" · ")[0].replace(/^livre /, "livre: "), value: limit.percentText ?? ABSENT, strong: true, tone: limit.attention ? "attention" : "plain", mini: { kind: "bar", parts: [{ percent: Math.min(100, Number.isFinite(pct) ? pct : 0), color: limit.attention ? T.amber : color }] } });
  } else if (state === "conferir") {
    themes.push({ id: "limit", name: THEME_NAMES.limit, meta: "O limite informado é menor que o usado", value: "conferir", strong: true, tone: "conferir", mini: { kind: "bar", parts: [{ percent: 100, color: T.amber }] } });
  } else if (state === "sem-limite") {
    themes.push({ id: "limit", name: THEME_NAMES.limit, meta: "Limite não informado", value: ABSENT, strong: true, tone: "plain", mini: null });
  } else {
    themes.push({ id: "limit", name: THEME_NAMES.limit, meta: ABSENT, value: ABSENT, strong: true, tone: "plain", mini: null });
  }

  if (raw?.items_count === 0) return themes;

  // 3 · Ritmo do gasto
  // Mesma base e mesmo número do gráfico (alignPace): o mini e a diferença saem das mesmas séries.
  const prev = addMonths(selected, -1);
  const prevRow = (history ?? []).find((r) => r.year === prev.year && r.month === prev.month);
  const { pace } = alignPace(raw?.spending_pace, {
    installmentsCents: raw?.commitments_summary ? toCents(raw.commitments_summary.installments_total) : null,
    previousInstallmentsCents: prevRow ? toCents(prevRow.installments_amount) : null, closed,
  });
  const summary = paceSummary({ pace, today, closed });
  const delta = summary?.deltaCents ?? null;
  themes.push({
    id: "pace", name: THEME_NAMES.pace, strong: false,
    meta: delta == null ? `sem ${prevName} para comparar` : `${fmtCents(Math.abs(delta), currency)} a ${delta >= 0 ? "mais" : "menos"} que ${prevName}`,
    value: delta == null ? ABSENT : fmtSignedCents(delta, currency), tone: "plain",
    mini: delta == null ? null : { ...paceMini({ pace, summary }), lastTone: delta >= 0 ? "up" : "down" },
  });
  if (themes[2].mini && !themes[2].mini.bars) themes[2].mini = null;

  // 4 · O que mudou
  if (raw?.changes && raw.changes.previous_available === false) {
    themes.push({ id: "changes", name: THEME_NAMES.changes, meta: `sem ${prevName} para comparar`, value: ABSENT, strong: false, tone: "plain", mini: null });
  } else {
    // A contagem é a da folha: séries (novas/saíram/subiram/caíram) + categorias que mudaram + "Compras do ciclo" (one_off).
    const c = changesCounts(raw?.changes);
    const model = changeRows({ changes: raw?.changes, prevName, thisName: "", currency });
    const catN = model.categories.length;
    const total = model.items.length + catN + (model.oneOff ? 1 : 0);
    const parts = [
      c.added ? `${c.added} ${c.added === 1 ? "nova" : "novas"}` : null,
      c.removed ? `${c.removed} ${c.removed === 1 ? "saiu" : "saíram"}` : null,
      c.up ? `${c.up} ${c.up === 1 ? "subiu" : "subiram"}` : null,
      c.down ? `${c.down} ${c.down === 1 ? "caiu" : "caíram"}` : null,
      catN ? plural(catN, "categoria", "categorias") : null,
      model.oneOff ? "compras do ciclo" : null,
    ].filter(Boolean);
    themes.push({ id: "changes", name: THEME_NAMES.changes, meta: !raw?.changes ? ABSENT : parts.length ? parts.join(" · ") : "nada mudou", value: raw?.changes ? String(total) : ABSENT, strong: false, tone: "plain", mini: null });
  }

  // 5 · Categorias
  const cats = (raw?.category_breakdown ?? []).filter((c) => toCents(c.total) != null);
  if (cats.length === 0) {
    themes.push({ id: "categories", name: THEME_NAMES.categories, meta: ABSENT, value: ABSENT, strong: false, tone: "plain", mini: null });
  } else {
    const budgetPart = budgetCount == null ? "" : budgetCount === 0 ? " · sem orçamento" : ` · ${budgetCount} com orçamento`;
    themes.push({
      id: "categories", name: THEME_NAMES.categories, meta: `maior: ${cats[0].category_name}${budgetPart}`, value: fmtCents(toCents(cats[0].total), currency), strong: false, tone: "plain",
      mini: { kind: "bar", parts: cats.map((c) => ({ percent: Number(c.percentage) || 0, color: c.category_color ?? T.categoryNeutral })) },
    });
  }

  // 6 · Parcelas e estornos
  const cs = raw?.commitments_summary;
  const inst = toCents(cs?.installments_total);
  if (!cs || inst == null) {
    themes.push({ id: "installments", name: THEME_NAMES.installments, meta: ABSENT, value: ABSENT, strong: false, tone: "plain", mini: null });
  } else {
    const refunds = cs.refunds_count > 0 ? ` · ${plural(cs.refunds_count, "estorno", "estornos")} · ${fmtCents(toCents(cs.refunds_total), currency)}` : " · nenhum estorno";
    themes.push({
      id: "installments", name: THEME_NAMES.installments, meta: `${plural(cs.installments_count, "parcela", "parcelas")}${refunds}`, value: fmtCents(inst, currency), strong: false, tone: "plain",
      mini: total ? { kind: "bar", parts: [{ percent: Math.min(100, Math.round((inst / total) * 100)), color }] } : null,
    });
  }
  return themes;
}

const TONE = { up: T.redDeep, down: T.greenDeep, attention: T.amberDeep, conferir: T.amberInk, plain: null };

/** FC.13: mini gráfico de 54×22 (barras) ou 54×6 (proporção), sem eixo nem rótulo (`aria-hidden`). */
export function MiniChart({ mini, color }) {
  if (!mini) return null;
  if (mini.kind === "bars") {
    const lastColor = mini.lastTone ? TONE[mini.lastTone] : color;
    return (
      <div data-testid="mini-bars" aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", gap: SPACE[2], width: SIZE.miniChart.w, height: SIZE.miniChart.h }}>
        {mini.bars.map((b, i) => (
          <div key={i} data-last={b.last ? "true" : "false"} style={{ flex: 1, height: `${b.heightPct}%`, borderRadius: RADIUS.barTopXs, background: b.last ? lastColor ?? T.categoryNeutral : colorTone(color ?? T.categoryNeutral, "light") }} />
        ))}
      </div>
    );
  }
  return (
    <div data-testid="mini-bar" aria-hidden="true" style={{ display: "flex", width: SIZE.miniChart.w, height: SIZE.miniChart.bar, borderRadius: RADIUS.pill, overflow: "hidden", background: T.grayLight }}>
      {mini.parts.map((p, i) => <div key={i} style={{ width: `${Math.min(100, p.percent)}%`, background: p.color }} />)}
    </div>
  );
}

function ThemeValue({ theme, color }) {
  const tone = TONE[theme.tone];
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: SPACE[4] }}>
      <span style={{ ...(theme.strong ? TYPE.rowName : TYPE.rowText), color: tone ?? (theme.strong ? T.ink : T.inkLight) }}>{theme.value}</span>
      <MiniChart mini={theme.mini} color={color} />
    </span>
  );
}

/** FC.06: "Resumo da fatura" com os 6 temas; cada linha abre a folha do tema (`onOpen(themeId, rowEl)`). `loading` = 6 linhas em esqueleto. */
export function InvoiceSummaryRows({ themes, color, loading = false, onOpen }) {
  const aside = <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>toque para ver</span>;
  if (loading) {
    return (
      <RowGroup title="Resumo da fatura" aside={aside}>
        {THEME_IDS.map((id) => <div key={id} data-testid="summary-row-skeleton" style={{ padding: `${SPACE[6]}px ${SPACE[14]}px` }}><SkelBlock height={44} /></div>)}
      </RowGroup>
    );
  }
  return (
    <div data-testid="invoice-summary">
      <RowGroup title="Resumo da fatura" aside={aside}>
        {themes.map((t) => (
          <ListRow key={t.id} name={t.name} meta={t.meta} value={<ThemeValue theme={t} color={color} />} chevron ariaLabel={`${t.name}: ${t.value}. ${t.meta}`}
            onPress={() => onOpen?.(t.id)} />
        ))}
      </RowGroup>
    </div>
  );
}
