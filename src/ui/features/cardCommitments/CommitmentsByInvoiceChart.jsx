import { useState } from "react";

import { ChoiceChip } from "../../components/ChoiceChip.jsx";
import { CARD_PAD, CONTROL_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { Skel, cardBox } from "./CommitmentsCard.jsx";
import { fmtCents, monthName, monthShort, shortMonthYear } from "../cards/model/format.js";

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

// ---- celular (CC.38–CC.44)

const swatch8 = (color) => <span data-swatch aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: color, display: "inline-block", flex: "none" }} />;
const M_TOP = "3px 3px 1px 1px"; // tokens-ok: topo da pilha de 2 partes (CC.42)
const M_BASE = "1px"; // tokens-ok: base da pilha de 2 partes (CC.42)
const M_AREA = 120; // tokens-ok: altura da área das barras no celular (CC.41)

/**
 * Pure (CC.40): the text of the two period chips on the phone ("Pagas: últimas 6", "Que vêm: próximas 12"). `paid`/`future` are the
 * choices of the sheet (number, "none"/"all"/"last", or a range); `period` is `paidPeriod`'s answer (its label tells "Últimas 24 faturas").
 */
export function mobilePeriodLabels({ paid, future, period }) {
  let paidText = "Pagas: escolher";
  if (paid === "none") paidText = "Pagas: nenhuma";
  else if (paid === "all") paidText = period?.label === "Últimas 24 faturas" ? "Pagas: últimas 24" : "Pagas: desde o início";
  else if (typeof paid === "number") paidText = `Pagas: últimas ${paid}`;
  else if (paid && period?.label && period.from && period.to) paidText = `Pagas: ${shortMonthYear(period.from)}–${shortMonthYear(period.to)}`;
  let futureText;
  if (future === "last") futureText = "Que vêm: até a última parcela";
  else if (future && typeof future === "object") futureText = `Que vêm: até ${shortMonthYear(future)}`;
  else futureText = `Que vêm: próximas ${future}`;
  return { paid: paidText, future: futureText };
}

/**
 * Pure (CC.43): which columns get a month label: the current one always, then the first and every 3rd; never two neighbouring columns
 * (the one after the current only gets a label when it is not next to another one, so "dez" and "jan" never touch).
 */
export function labelledBars(bars, openAt) {
  const set = new Set();
  if (openAt >= 0) set.add(openAt);
  bars.forEach((_, i) => {
    if (set.has(i) || !(i === 0 || i % 3 === 0 || i === openAt + 1)) return;
    if (set.has(i - 1) || set.has(i + 1)) return;
    set.add(i);
  });
  return set;
}

/**
 * CC.38–CC.44: "Compromissos por fatura" no celular: chips de período, uma barra por fatura (cronológica), o mês só na 1ª, a cada 3, na
 * atual e na seguinte; o 1º toque numa barra mostra o total e o 2º abre aquela fatura (T128). Mesmos dados e mesma pilha do computador.
 */
export function MobileCommitmentsChart({ bars, currency, todayYear, status, historyError, labels, onOpenPeriod, onRetryFuture, onRetryHistory, onPick }) {
  const [hot, setHot] = useState(null);
  const openAt = bars.findIndex((b) => b.label.includes("·"));
  const labelled = labelledBars(bars, openAt);
  const first = bars[0];
  const last = bars.at(-1);
  const area = first && last ? `Compromissos por fatura de ${shortMonthYear(first)} a ${shortMonthYear(last)}` : "Compromissos por fatura";
  return (
    <section data-testid="commitments-chart" aria-labelledby="chart-title" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.mobile, boxSizing: "border-box", minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <h2 id="chart-title" style={{ ...TYPE.cardTitleMobile, color: T.ink, margin: 0 }}>Compromissos por fatura</h2>
      <span style={{ display: "flex", flexWrap: "wrap", gap: SPACE[6] }}>
        <ChoiceChip tone="active" height={36} label={`${labels.paid} ▾`} aria-haspopup="dialog" onClick={(e) => onOpenPeriod(e.currentTarget)} />
        <ChoiceChip tone="active" height={36} label={`${labels.future} ▾`} aria-haspopup="dialog" onClick={(e) => onOpenPeriod(e.currentTarget)} />
      </span>
      {status === "error" ? <SectionError text="Não foi possível carregar as faturas." onRetry={onRetryFuture} /> : status !== "ready" ? <Skel height={M_AREA} /> : (
        <>
          {historyError ? <SectionError text="Não foi possível carregar as faturas." onRetry={onRetryHistory} /> : null}
          <div role="group" aria-label={area} data-testid="chart-area" style={{ display: "flex", alignItems: "stretch", gap: 3, height: M_AREA }}>{/* tokens-ok: gap 3 entre barras (CC.41) */}
            {bars.map((b, i) => {
              const key = `${b.year}-${b.month}`;
              const colors = COLORS[b.phase] ?? COLORS.future;
              const shown = hot === key;
              const subs = b.partial ? 0 : (b.recurringCents ?? 0);
              const current = b.label.includes("·");
              const align = i < 2 ? "flex-start" : i >= bars.length - 2 ? "flex-end" : "center";
              return (
                <button key={key} type="button" data-testid="commitment-bar" data-key={key} data-phase={b.phase} aria-label={barAriaLabel(b, todayYear, currency)}
                  onClick={() => (hot === key ? onPick({ year: b.year, month: b.month }) : setHot(key))}
                  style={{ flex: 1, minWidth: 0, height: "100%", minHeight: TOUCH_TARGET, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: SPACE[2], padding: 0, background: "none", border: "none", cursor: "pointer", position: "relative" }}>
                  <span style={{ display: "flex", width: 0, minHeight: 14, justifyContent: align, overflow: "visible" }}>{/* tokens-ok: faixa do valor, 14 */}
                    {shown ? <span style={{ ...TYPE.chipLabel, color: T.ink, whiteSpace: "nowrap" }}>{b.partial ? "—" : b.valueText}</span> : null}
                  </span>
                  <span aria-hidden="true" style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "flex-end" }}>
                    <span data-testid="bar-stack" style={{ width: "100%", maxWidth: BAR_MAX_W, height: `${b.heightPct ?? 0}%`, minHeight: 2, display: "flex", flexDirection: "column", gap: 1 }}>{/* tokens-ok: gap 1 entre partes (CC.42) */}
                      {subs > 0 ? <span data-testid="bar-subscriptions" style={{ flexGrow: subs, flexShrink: 1, flexBasis: 0, minHeight: 1, background: colors.subscriptions, borderRadius: partsOf(b) === 2 ? M_TOP : RADIUS.barTopXs }} /> : null}
                      {(b.installmentsCents ?? 0) > 0 ? <span data-testid="bar-installments" style={{ flexGrow: b.installmentsCents, flexShrink: 1, flexBasis: 0, minHeight: 1, background: colors.installments, borderRadius: partsOf(b) === 2 ? M_BASE : RADIUS.barTopXs }} /> : null}
                    </span>
                  </span>
                  <span data-testid="bar-month" style={{ ...(current ? TYPE.chartAxisActive : TYPE.chartAxis), height: 12, color: current || shown ? T.ink : T.inkLight, whiteSpace: "nowrap", overflow: "visible", width: 0, display: "flex", justifyContent: align }}>{labelled.has(i) ? monthShort(b.month) : ""}</span>{/* tokens-ok: altura do rótulo do mês, 12 (CC.43) */}
                </button>
              );
            })}
          </div>
          <span data-testid="chart-legend" style={{ display: "flex", flexWrap: "wrap", gap: SPACE[12], ...TYPE.caption, color: T.inkLight }}>
            <span style={{ ...group, gap: SPACE[4] }}>{swatch8(T.purpleSoft)}parcelas</span>
            <span style={{ ...group, gap: SPACE[4] }}>{swatch8(T.tealBar)}assinaturas</span>
            <span>toque numa barra para ver</span>
          </span>
        </>
      )}
    </section>
  );
}
