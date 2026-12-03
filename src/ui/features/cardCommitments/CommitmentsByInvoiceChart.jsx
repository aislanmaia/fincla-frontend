import { useState } from "react";

import { CONTROL_H, RADIUS, SIZE, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { Skel, cardBox } from "./CommitmentsCard.jsx";
import { fmtCents, monthName, shortMonthYear } from "../cards/model/format.js";

const AREA = 270; // tokens-ok: altura da área das barras (CP.40)
export const BAR_MAX_W = 160; // tokens-ok: largura máxima da pilha (CP.41)
const COLORS = {
  paid: { installments: T.categoryNeutral, subscriptions: T.inkFaint },
  current: { installments: T.purpleNight, subscriptions: T.tealDeep },
  future: { installments: T.purpleSoft, subscriptions: T.tealBar },
};

/** The month label under a bar: the year only when it is not the current one ("nov · atual" keeps its tag). */
export const barLabel = (bar, todayYear) => (bar.label.includes("·") || bar.year === todayYear ? bar.label : shortMonthYear(bar));

/** The spoken name of a bar: the whole value, or the parts with "—" when the subscriptions are not known (never 0). */
export function barAriaLabel(bar, todayYear, currency) {
  const when = `${monthName(bar.month)}${bar.year === todayYear ? "" : ` de ${bar.year}`}${bar.label.includes("·") ? ", atual" : ""}`;
  const value = bar.partial ? `parcelas ${fmtCents(bar.installmentsCents, currency)} · assinaturas —` : bar.valueText;
  return `Fatura de ${when}: ${value}`;
}

const partsOf = (b) => ((b.partial ? 0 : (b.recurringCents ?? 0)) > 0 ? 1 : 0) + ((b.installmentsCents ?? 0) > 0 ? 1 : 0);

/** A period chip (CP.38): the label with a caret that opens the "Período" panel anchored to it. */
export function PeriodChip({ chipRef, label, expanded, onOpen }) {
  return (
    <button ref={chipRef} type="button" aria-haspopup="dialog" aria-expanded={expanded} onClick={onOpen}
      style={{ ...TYPE.chipLabel, minHeight: CONTROL_H.xs, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.pill, border: `1px solid ${T.blue}`, background: T.blueLight, color: T.blueDeep, cursor: "pointer", whiteSpace: "nowrap" }}>{`${label} ▾`}</button>
  );
}

const group = { display: "flex", alignItems: "center", gap: SPACE[8] };
const swatch = (color) => <span data-swatch aria-hidden="true" style={{ width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: color, display: "inline-block", flex: "none" }} />;
/**
 * CP.35–CP.45 (N62): "Compromissos por fatura". Uma barra por fatura = parcelas + assinaturas; o valor só aparece na barra apontada ou
 * focada; paga em cinza, a aberta no tom escuro, as próximas no tom claro (sólidos). Clicar abre aquela fatura em Faturas.
 * Cada fonte fala por si: `by_invoice` com erro troca o gráfico pela mensagem; `history` com erro mantém as barras que vieram.
 */
export function CommitmentsByInvoiceChart({ bars, currency, todayYear, status, historyError, paidChip, futureChip, onRetryFuture, onRetryHistory, onPick }) {
  const [hot, setHot] = useState(null);
  return (
    <section data-testid="commitments-chart" aria-labelledby="chart-title" style={{ ...cardBox, display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: SPACE[12] }}>
        <h2 id="chart-title" style={{ ...TYPE.cardTitleMobile, color: T.ink, margin: 0 }}>Compromissos por fatura</h2>
        <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: SPACE[16] }}>
          <span data-testid="chart-legend" style={{ display: "flex", gap: SPACE[16], ...TYPE.note, color: T.inkLight }}>
            <span style={group}>{swatch(T.purpleSoft)}parcelas</span>
            <span style={group}>{swatch(T.tealBar)}assinaturas</span>
          </span>
          <span style={group}><span style={{ ...TYPE.note, color: T.inkLight }}>Já pagas</span>{paidChip}</span>
          <span style={group}><span style={{ ...TYPE.note, color: T.inkLight }}>Que ainda vêm</span>{futureChip}</span>
        </span>
      </div>
      {status === "error" ? <SectionError text="Não foi possível carregar as faturas." onRetry={onRetryFuture} /> : status !== "ready" ? <Skel height={AREA} /> : (
        <>
          {historyError ? <SectionError text="Não foi possível carregar as faturas." onRetry={onRetryHistory} /> : null}
          <div role="group" aria-label="Faturas" style={{ overflowX: "auto" }}>
            <div data-testid="chart-area" style={{ display: "flex", alignItems: "flex-end", gap: SPACE[10], height: AREA + SPACE[6], paddingTop: SPACE[6], minWidth: bars.length * 64 }}>{/* tokens-ok: 64 por barra, a grade rola de lado (T4) */}
              {bars.map((b) => {
                const key = `${b.year}-${b.month}`;
                const colors = COLORS[b.phase] ?? COLORS.future;
                const shown = hot === key;
                const subs = b.partial ? 0 : (b.recurringCents ?? 0);
                return (
                  <button key={key} type="button" data-testid="commitment-bar" data-key={key} data-label={barLabel(b, todayYear)} data-phase={b.phase} data-installments={b.installmentsCents ?? ""}
                    aria-label={barAriaLabel(b, todayYear, currency)} onClick={() => onPick({ year: b.year, month: b.month })}
                    onMouseEnter={() => setHot(key)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(key)} onBlur={() => setHot(null)}
                    style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: SPACE[6], padding: 0, background: "none", border: "none", cursor: "pointer" }}>
                    <span style={{ ...TYPE.chipLabel, minHeight: 18, color: T.ink, whiteSpace: "nowrap" }}>{shown ? (b.partial ? "—" : b.valueText) : null}</span>
                    <span aria-hidden="true" style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                      <span data-testid="bar-stack" style={{ width: "72%", maxWidth: BAR_MAX_W, height: `${b.heightPct ?? 0}%`, minHeight: 2, display: "flex", flexDirection: "column", gap: 2 }}>{/* tokens-ok: gap 2 entre partes (CP.41) */}
                        {subs > 0 ? <span data-testid="bar-subscriptions" style={{ flexGrow: subs, flexShrink: 1, flexBasis: 0, minHeight: 2, background: colors.subscriptions, borderRadius: partsOf(b) === 2 ? "8px 8px 0 0" : RADIUS.barTop }} /> : null}
                        {(b.installmentsCents ?? 0) > 0 ? <span data-testid="bar-installments" style={{ flexGrow: b.installmentsCents, flexShrink: 1, flexBasis: 0, minHeight: 2, background: colors.installments, borderRadius: partsOf(b) === 2 ? "0 0 3px 3px" : RADIUS.barTop }} /> : null}
                      </span>
                    </span>
                    <span style={{ ...(b.label.includes("·") ? TYPE.axisLabelActive : TYPE.axisLabel), color: shown || b.label.includes("·") ? T.ink : T.inkLight, whiteSpace: "nowrap" }}>{barLabel(b, todayYear)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
