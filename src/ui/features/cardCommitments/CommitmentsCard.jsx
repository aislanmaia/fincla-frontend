import { useId, useState } from "react";

import { SkelBlock } from "../../components/Skeleton.jsx";
import { BAR_H, CARD_PAD, RADIUS, SIZE, SPACE, T } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { commitmentRatio, forecastParts, reliefHeadline } from "../cards/model/commitments.js";
import { fmtCents, monthName, toCents } from "../cards/model/format.js";

/** Selo pequeno dos cartões (pad 2 8, CP.10/CP.23). */
export const BADGE_PAD = "2px 8px";

/** Ênfase em linha dentro de uma frase (peso 600 do corpo, sem mudar o tamanho). */
export function Strong({ children }) {
  return <b style={{ fontWeight: 600 }}>{children}</b>;{/* tokens-ok: ênfase em linha na frase */}
}

export const cardBox = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: CARD_PAD.desktop, boxSizing: "border-box", minWidth: 0 };

/** A placeholder with the final height (§5): the block never looks empty while it has not arrived. */
export function Skel({ height = 40 }) {
  return <div data-testid="commitments-skeleton"><SkelBlock height={height} /></div>;
}

const PART_COLORS = { installments: T.purple, subscriptions: T.teal, annual: T.tealBar, other: T.categoryNeutral };

/** Pure: what the "já prevista" column shows (N57a/N57b). `null` = hide the column; `unknown` = a part could not be read ("—", never zero). */
export function forecastView(forecast, currency) {
  if (!forecast) return null;
  const monthLabel = monthName(forecast.invoice.month);
  const parts = forecastParts(forecast.entry);
  if (!parts) return { monthLabel, unknown: true, totalText: fmtCents(null, currency), parts: [] };
  return {
    monthLabel, unknown: false, totalText: fmtCents(parts.totalCents, currency), consistent: parts.consistent,
    parts: parts.parts.map((p) => ({ key: p.id, label: p.label, cents: p.cents, valueText: fmtCents(p.cents, currency), color: PART_COLORS[p.id] ?? T.categoryNeutral })),
  };
}

/** The split bar (width = value, N57b) and its legend, colour · name · value; the parts sum to the total in cents. */
function ForecastBar({ parts }) {
  if (parts.length === 0) return null;
  return (
    <>
      <span role="img" aria-label="Partes da fatura prevista" style={{ display: "flex", height: BAR_H.category, borderRadius: RADIUS.pill, overflow: "hidden", margin: `${SPACE[4]}px 0` }}>
        {parts.map((p) => <span key={p.key} style={{ flex: p.cents, background: p.color, minWidth: 0 }} />)}
      </span>
      <span style={{ display: "grid", gridTemplateColumns: `repeat(${parts.length === 4 ? 2 : parts.length}, minmax(0, 1fr))`, gap: SPACE[8] }}>
        {parts.map((p) => (
          <span key={p.key} data-testid="legend-item" style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6], ...TYPE.note, color: T.inkLight }}>
              <span data-swatch aria-hidden="true" style={{ flex: "none", width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: p.color }} />{p.label}
            </span>{" "}
            <b style={{ ...MONEY_SIZES.row, color: T.ink }}>{p.valueText}</b>
          </span>
        ))}
      </span>
    </>
  );
}

function ElevatedTip() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center", marginLeft: SPACE[8] }}>
      <button type="button" aria-label="Por que elevado" aria-describedby={open ? id : undefined} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        style={{ ...TYPE.verdict, display: "inline-flex", alignItems: "center", justifyContent: "center", width: SIZE.swatchLg + 2, height: SIZE.swatchLg + 2, padding: 0, border: "none", borderRadius: RADIUS.pill, background: T.grayLight, color: T.inkMid, cursor: "pointer" }}>ⓘ</button>{/* tokens-ok: ícone ⓘ 14×14 (CP.11) */}
      {open ? (
        <span id={id} role="tooltip" style={{ ...TYPE.tip, position: "absolute", left: "100%", marginLeft: SPACE[6], top: "50%", transform: "translateY(-50%)", zIndex: 5, width: SIZE.tipWidth, padding: "9px 12px", background: T.ink, color: T.darkText, borderRadius: RADIUS.control, boxShadow: T.pop }}>{/* tokens-ok: pad 9 12 da dica (CP.11) */}
          A partir de 30% do limite comprometido por parcelas e assinaturas todo mês, consideramos o comprometimento elevado.
        </span>
      ) : null}
    </span>
  );
}

const col = { display: "flex", flexDirection: "column", gap: SPACE[4], minWidth: 0 };
const label = { ...TYPE.note, color: T.inkLight };
const value = { ...MONEY_SIZES.metric, color: T.ink };

/**
 * CP.04–CP.18: o card de números. Colunas: "já prevista" (só `by_invoice`), "Comprometimento mensal", "Quando alivia" (some sem
 * parcelas) e "Você gasta em assinaturas" (some sem assinaturas). Cada fonte fala por si: carregando = esqueleto, erro = mensagem
 * do bloco ("—" na coluna), nunca zero.
 */
export function CommitmentsCard({ currency, future, recurring, card, openInstallmentsCents, hasInstallments, relief, onRetryFuture, onRetryRecurring, onInformLimit, showRecurringError = true }) {
  const forecast = future.status === "ready" ? forecastView(future.forecast, currency) : null;
  const recurringReady = recurring.status === "ready";
  const limitCents = toCents(card.credit_limit);
  const monthlyCents = recurringReady ? toCents(recurring.totals?.monthly) : null;
  const ratio = recurringReady && future.status === "ready" ? commitmentRatio({ installmentsCents: openInstallmentsCents, monthlyTotalCents: monthlyCents, limitCents }) : null;
  const headline = relief ? reliefHeadline(relief) : null;
  const hasItems = recurringReady && recurring.items.length > 0;
  const yearlyCents = recurringReady ? toCents(recurring.totals?.yearly) : null;
  const futureLoading = future.status !== "ready" && future.status !== "error";
  const recurringLoading = recurring.status !== "ready" && recurring.status !== "error";
  return (
    <section data-testid="commitments-summary" aria-label="Resumo dos compromissos" style={{ ...cardBox, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: SPACE[24] }}>
      {futureLoading ? <div style={col}><Skel height={72} /></div> : null}
      {future.status === "error" || (future.status === "ready" && future.byInvoice == null) ? (
        <div data-testid="forecast-error" style={col}><SectionError text="Não foi possível carregar a fatura prevista." onRetry={onRetryFuture} /></div>
      ) : null}
      {forecast ? (
        <div data-testid="forecast-column" style={col}>
          <span data-testid="forecast-label" style={label}>{`Fatura de ${forecast.monthLabel} · já prevista`}</span>
          <span data-testid="forecast-total" style={value}>{forecast.totalText}</span>
          <ForecastBar parts={forecast.parts} />
        </div>
      ) : null}
      {recurringLoading ? <div style={col}><Skel height={72} /></div> : (
        <div data-testid="ratio-column" style={col}>
          <span style={label}>Comprometimento mensal</span>
          {recurring.status === "error" || !ratio ? <span data-testid="ratio-value" style={value}>—</span> : (
            <span style={{ display: "flex", alignItems: "center" }}>
              <span data-testid="ratio-value" style={value}>{ratio.text}</span>
              {ratio.elevated ? <><span style={{ ...TYPE.verdict, marginLeft: SPACE[8], padding: "2px 8px", borderRadius: RADIUS.pill, background: T.amberLight, color: T.amberInk }}>Elevado</span><ElevatedTip /></> : null}{/* tokens-ok: selo pad 2 8 (CP.10) */}
            </span>
          )}
          {ratio?.noLimit ? <button type="button" onClick={onInformLimit} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", alignSelf: "flex-start" }}>Informar limite</button> : null}
          {ratio && !ratio.noLimit ? <span style={label}>{`${fmtCents(openInstallmentsCents + monthlyCents, currency)} do limite de ${fmtCents(limitCents, currency)}`}</span> : null}
        </div>
      )}
      {hasInstallments && headline ? (
        <div data-testid="relief-column" style={col}>
          <span style={label}>Quando alivia</span>
          <span style={value}>{headline.valueLabel}</span>
          <span style={label}>{headline.detail}</span>
        </div>
      ) : null}
      {hasItems ? (
        <div data-testid="spend-column" style={col}>
          <span style={label}>Você gasta em assinaturas</span>
          <span style={value}>{`${fmtCents(monthlyCents, currency)}/mês`}</span>
          <span style={label}>{`${fmtCents(yearlyCents, currency)} por ano`}</span>
        </div>
      ) : null}
      {recurring.status === "error" && showRecurringError ? <div style={{ gridColumn: "1 / -1" }}><SectionError text="Não foi possível carregar as assinaturas." onRetry={onRetryRecurring} /></div> : null}
    </section>
  );
}

const lineRow = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: SPACE[10], padding: `${SPACE[8]}px 0`, borderTop: `1px solid ${T.grayLight}` };

/** CP.74–CP.79: "Faturas que ficam mais leves" (the invoice after the last installment, with the value of the LAST installment). */
export function ReliefCard({ rows, footer }) {
  return (
    <div data-testid="relief-card" style={{ ...cardBox, display: "flex", flexDirection: "column", gap: SPACE[4] }}>
      <b style={{ ...TYPE.cardTitle, color: T.ink }}>Faturas que ficam mais leves</b>
      {rows.map((r) => (
        <div key={r.key} data-testid="relief-row" style={lineRow}>
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <b style={{ ...TYPE.chipValue, color: T.ink }}>{r.title}</b>
            <span style={{ ...TYPE.note, color: T.inkLight }}>{r.detail}</span>
          </span>
          <b style={{ ...TYPE.chipValue, color: T.greenDeep, whiteSpace: "nowrap" }}>{r.valueText}</b>
        </div>
      ))}
      <span style={{ ...TYPE.note, color: T.inkLight, paddingTop: SPACE[6] }}>{footer}</span>
    </div>
  );
}

/** CP.80–CP.82 (N63): "Média por categoria · jun a nov". Loading and error stay in the card, never an empty one. */
export function AverageCard({ currency, average, periodLabel, loading, error, onRetry }) {
  if (error) return <div data-testid="average-card" style={cardBox}><SectionError text="Não foi possível carregar as faturas." onRetry={onRetry} /></div>;
  if (loading) return <div data-testid="average-card" style={cardBox}><Skel height={96} /></div>;
  if (!average) return null;
  return (
    <div data-testid="average-card" style={{ ...cardBox, display: "flex", flexDirection: "column", gap: SPACE[4] }}>
      <b style={{ ...TYPE.cardTitle, color: T.ink }}>{average.title}</b>
      {average.rows.map((r) => (
        <div key={r.id} data-testid="average-row" style={lineRow}>
          <span style={{ ...TYPE.support, color: T.ink }}>{r.name}</span>
          <b style={{ ...TYPE.chipValue, color: T.ink }}>{fmtCents(r.averageCents, currency)}</b>
        </div>
      ))}
      <span style={{ ...TYPE.note, color: T.inkLight, paddingTop: SPACE[4] }}>{`Segue o mesmo recorte do gráfico por fatura (“${periodLabel}”).`}</span>
    </div>
  );
}
