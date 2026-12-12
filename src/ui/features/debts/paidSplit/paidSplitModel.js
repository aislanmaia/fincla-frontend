import { T } from "../../../tokens.js";
import { ABSENT, fmtMoney } from "../model/debtFormat.js";

/** Cores das partes (nome · valor na legenda): juros = custo (âmbar); abateu a dívida = verde; tarifas = neutro. */
export const PART_COLOR = Object.freeze({ interest: T.amber, principal: T.green, fees: T.categoryNeutral });

const positive = (aggregate) => aggregate?.total && Number(aggregate.total.amount) > 0;
const totalText = (aggregate) => (aggregate?.total ? fmtMoney(aggregate.total) : ABSENT);

/**
 * O que o card "Dívidas no período" mostra, a partir da resposta do E30.
 * - `visible`: só quando houve pagamento em dívida (algum valor conhecido, ou ao menos uma parte sem divisão); nunca "R$ 0".
 * - `paid` / `interest` / `principal`: texto do total convertido, "—" quando não há (sem cotação).
 * - `unconverted`: duas moedas sem cotação; `breakdown` lista cada moeda.
 * - `parts`: as partes da barra (só as conhecidas e > 0), por moeda quando não convertido.
 * - `excludedLine`: "Parte dos pagamentos sem divisão conhecida (N)" quando algo ficou de fora.
 */
export function paidSplitView(data) {
  if (!data) return { visible: false };
  const byDebt = data.by_debt ?? [];
  const excluded = data.excluded ?? [];
  const visible = byDebt.length > 0 || excluded.length > 0;
  const total = data.total_paid;
  const unconverted = !total?.total && (total?.by_currency?.length ?? 0) >= 2;
  const breakdown = (aggregate) => (unconverted ? (aggregate?.by_currency ?? []).map((m) => fmtMoney(m)).join(" + ") : null);
  const mk = (key, label, aggregate) => {
    if (unconverted) {
      return (aggregate?.by_currency ?? []).map((m) => ({ key: `${key}-${m.currency}`, label, amount: m.amount, currency: m.currency, color: PART_COLOR[key] }));
    }
    return positive(aggregate) ? [{ key, label, amount: aggregate.total.amount, currency: aggregate.total.currency, color: PART_COLOR[key] }] : [];
  };
  const parts = [...mk("interest", "Juros", data.interest), ...mk("principal", "Abateram a dívida", data.principal), ...mk("fees", "Tarifas", data.fees)];
  return {
    visible,
    hasKnown: byDebt.length > 0,
    paid: totalText(total),
    interest: totalText(data.interest),
    principal: totalText(data.principal),
    fees: data.fees?.total ? totalText(data.fees) : null,
    unconverted,
    breakdown: breakdown(total),
    interestBreakdown: breakdown(data.interest),
    principalBreakdown: breakdown(data.principal),
    parts,
    excludedCount: excluded.length,
    excludedLine: excluded.length > 0 ? `Parte dos pagamentos sem divisão conhecida (${excluded.length})` : null,
  };
}
