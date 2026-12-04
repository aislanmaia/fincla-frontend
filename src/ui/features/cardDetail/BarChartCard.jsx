import { RADIUS, SPACE, T, colorTone } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { compareInvoice, fmtCents, monthShort, toCents } from "../cards/model/format.js";
import { cycleWeeks } from "../cards/model/ledger.js";
import { fitAxisLabels } from "../cards/model/axisLabels.js";
import { useElementWidth } from "../cards/model/hooks/useElementWidth.js";

const AXIS_LABEL_H = 18; // tokens-ok: linha do rótulo do eixo com altura fixa (a escolhida em negrito não cresce)
const BAR_MAX_W = 56; // tokens-ok: largura máxima da barra (FA.35, prancha `.bar i`)
const BAR_MAX_W_SHEET = 34; // tokens-ok: largura máxima da barra na folha Comparação (FC.14a)
const AXIS_FONT = 12; // tokens-ok: maior corpo do rótulo do eixo (chipLabel 12/600), para a conta de largura ser conservadora
const SHEET_AREA = 120; // tokens-ok: área do gráfico da folha Comparação (FC.14a)

/**
 * FA.44: "Evolução das faturas": as últimas 6 + a próxima prevista. Rótulos: a paga mais recente "out · paga", as antigas "jun",
 * a aberta "nov · aberta", a prevista "dez · prevista". Tom: paga mid, antiga light, atual strong, prevista faint.
 * Cada barra leva em `target` a fatura que ela abre (a prevista abre a própria fatura prevista, não a aberta).
 */
export function evolutionBars({ invoices, byInvoice, selected, currency = null }) {
  const list = [...(invoices ?? [])].filter((i) => i.year != null && i.month != null).sort(compareInvoice).slice(-6);
  const lastPaid = [...list].reverse().find((i) => i.status === "paid") ?? null;
  const bars = list.map((i) => {
    const open = i.status === "open";
    const isLastPaid = lastPaid != null && i.year === lastPaid.year && i.month === lastPaid.month;
    return {
      key: `${i.year}-${i.month}`, kind: open ? "open" : "past", target: { year: i.year, month: i.month }, cents: i.totalCents, currency: i.currency ?? currency,
      label: `${monthShort(i.month)}${open ? " · aberta" : isLastPaid ? " · paga" : ""}`, tone: open ? "strong" : isLastPaid ? "mid" : "light",
    };
  });
  const forecast = (byInvoice ?? []).filter((e) => e.status === "forecast" && e.invoice).sort((a, b) => compareInvoice(a.invoice, b.invoice))[0];
  if (forecast) {
    bars.push({ key: `${forecast.invoice.year}-${forecast.invoice.month}`, kind: "forecast", target: { year: forecast.invoice.year, month: forecast.invoice.month }, cents: toCents(forecast.projected_total), currency, label: `${monthShort(forecast.invoice.month)} · prevista`, tone: "faint" });
  }
  const max = Math.max(0, ...bars.map((b) => b.cents ?? 0));
  return bars.map((b) => ({
    ...b,
    heightPct: b.cents != null && max > 0 ? (b.cents / max) * 100 : 0,
    selected: Boolean(selected) && b.target.year === selected.year && b.target.month === selected.month,
    valueText: fmtCents(b.cents, b.currency),
  }));
}

/** FA.35 (N31): as semanas do ciclo; só compras avulsas (as parcelas ficam fora). `null` = ainda não chegou. */
export function weekBars({ cycleStart, cycleEnd, today, byWeek, currency }) {
  return cycleWeeks({ cycleStart, cycleEnd, today, byWeek, invoiceCount: 1, currency });
}

/**
 * Gráfico de barras dos blocos "Saídas por semana" e "Evolução das faturas": cada barra é botão. O valor aparece só na barra
 * escolhida (T45). `bars` = [{ key, label, valueText, heightPct, color, selected, inProgress?, ariaLabel }].
 */
// O destaque por foco só vale para teclado (:focus-visible): abrir a folha não destaca a barra que recebeu o foco.
const focusVisible = (el) => { try { return el.matches(":focus-visible"); } catch { return true; } };

export function BarChartCard({ bars, onPick, onHot, area, compact = false }) {
  // A altura é proporcional à área: a maior barra enche o espaço entre o valor e o rótulo; 34/56 é a LARGURA máxima.
  const maxWidth = compact ? BAR_MAX_W_SHEET : BAR_MAX_W;
  // BUG-05: rótulo que não cabe na coluna vira a forma curta e, se ainda não cabe, é rareado (a escolhida/em curso ficam). O valor segue no aria-label.
  const [ref, width] = useElementWidth();
  const gap = compact ? SPACE[6] : SPACE[10];
  const slot = width == null ? null : (width - gap * (bars.length - 1)) / Math.max(1, bars.length);
  const labels = fitAxisLabels(bars.map((b) => {
    const full = compact ? b.label.split(" · ")[0] : b.label;
    return { full, short: b.shortLabel ?? b.label.split(" · ")[0], keep: Boolean(b.selected || b.inProgress), top: Boolean(b.inProgress) };
  }), slot, AXIS_FONT);
  return (
    <div ref={ref} role="group" style={{ display: "flex", alignItems: "flex-end", gap, height: compact ? SHEET_AREA : area, minWidth: 0 }}>
      {bars.map((b, index) => (
        <button key={b.key} type="button" aria-label={b.ariaLabel} aria-pressed={b.selected} data-testid="chart-bar" data-key={b.key} onClick={() => onPick(b)} onMouseEnter={() => onHot?.(b.key)} onFocus={(e) => { if (compact && !focusVisible(e.currentTarget)) return; onHot?.(b.key); }} onMouseLeave={() => onHot?.(null)} onBlur={() => onHot?.(null)}
          style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: SPACE[8], height: "100%", padding: 0, background: "none", border: "none", cursor: "pointer" }}>
          <span style={{ ...TYPE.chipLabel, color: T.ink, visibility: b.selected ? "visible" : "hidden", whiteSpace: "nowrap", ...(compact ? { alignSelf: index === 0 ? "flex-start" : index === bars.length - 1 ? "flex-end" : "center" } : null) }}>{b.valueText}</span>
          <span aria-hidden="true" style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
            <span data-testid="chart-bar-fill" style={{ width: "100%", maxWidth, height: `${b.heightPct}%`, minHeight: b.heightPct > 0 ? 4 : 0, background: b.color, borderRadius: RADIUS.barTop }} />{/* tokens-ok: altura mínima de 4 para barra não vazia */}
          </span>
          <span style={{ ...(b.inProgress || b.selected ? TYPE.chipLabel : compact ? TYPE.chartAxis : TYPE.caption), color: b.selected ? T.ink : T.inkLight, whiteSpace: "nowrap", height: AXIS_LABEL_H, lineHeight: `${AXIS_LABEL_H}px`, flexShrink: 0 }}>{labels[index] ?? ""}</span>
        </button>
      ))}
    </div>
  );
}

/** Cor da barra da Evolução, por tom (a cor do cartão em `colorTone`). */
export const evolutionColor = (cardColor, tone) => colorTone(cardColor ?? T.categoryNeutral, tone);
