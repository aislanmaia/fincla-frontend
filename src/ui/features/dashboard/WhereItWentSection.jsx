import React, { useMemo, useState } from "react";
import { Card } from "../../components/primitives";
import { SideDrawer } from "../../components/SideDrawer";
import { BottomSheet } from "../../components/BottomSheet";
import { fmtAbs as fmtAbsIn } from "../../formatters.js";
import { ConversionReceipt } from "./MoneyBits.jsx";
import { fmtTotals } from "../consultant/consultantCurrency.js";
import { CardEmptyWithCta } from "../shellExtras.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { isCurrentCalendarMonth, useCategoryBudgets } from "./useCategoryBudgets.js";

const MUTED = "#646E7C";

/** Quantas categorias o card mostra; o resto fica em "Detalhes". */
const CARD_ROWS = 5;

/** Soma das categorias com número, ou `null` se alguma não tem (ausência nunca vira zero) ou as moedas diferem. */
function sumCategories(categories) {
  const currencies = new Set();
  let sum = 0;
  for (const c of categories) {
    if (c.value == null) return null;
    currencies.add(c.currency ?? "");
    sum += c.value;
  }
  if (currencies.size > 1) return null;
  return { value: sum, currency: categories[0]?.currency ?? null };
}

/**
 * Sem total convertido (alguma categoria sem número honesto), o total do período por moeda: a soma de
 * cada moeda em todas as categorias, sem converter. `null` se alguma categoria não sabe suas partes.
 */
function sumByCurrency(categories) {
  const totals = new Map();
  for (const c of categories) {
    if (!c.parts?.length) return null;
    for (const { currency, amount } of c.parts) {
      if (currency == null || typeof amount !== "number") return null;
      totals.set(currency, (totals.get(currency) ?? 0) + amount);
    }
  }
  return [...totals.entries()].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }));
}

function isSingleCalendarMonth(range) {
  if (!range?.start || !range?.end) return false;
  return range.start.slice(0, 7) === range.end.slice(0, 7) && range.start.endsWith("-01");
}

function CategoryRow({ c, share, limit, fmtRowAbs }) {
  const pct = share != null ? Math.round(share * 100) : null;
  // Limite só para linha com número, na mesma moeda do orçamento.
  const showLimit = Boolean(limit) && c.value != null && (c.currency == null || limit.currency == null || c.currency === limit.currency);
  return (
    <div data-testid="where-row" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ ...G, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: T.ink }}>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
        {" "}
        <span style={{ ...MONEY, textAlign: "right", whiteSpace: "nowrap", flex: "none" }}>
          <b style={{ fontWeight: 700 }}>
            {c.value == null && c.byCurrency ? fmtTotals(c.byCurrency, fmtRowAbs) : fmtRowAbs(c.value, c.currency)}
          </b>
          {showLimit ? (
            <span style={{ color: MUTED }}> de {fmtRowAbs(limit.amount, limit.currency ?? c.currency)}</span>
          ) : (
            pct != null && <span style={{ color: MUTED }}> · {pct}%</span>
          )}
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: T.grayLight }}>
        {share != null && (
          <div data-testid="where-bar" style={{ width: `${Math.max(share * 100, 2)}%`, height: 8, borderRadius: 999, background: c.color }} />
        )}
      </div>
    </div>
  );
}

/** Seção "para onde foi": gastos por categoria, com valor, fatia do período e limite quando há orçamento. */
export function WhereItWentSection({ vm }) {
  const { fmtRowAbs, categoryData, appliedRange, organizationId, apiDataEnabled, isMobile, onNewTx } = vm;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const currentMonth = isCurrentCalendarMonth(appliedRange);
  const limits = useCategoryBudgets({ organizationId, enabled: Boolean(apiDataEnabled) && currentMonth });
  const total = useMemo(() => sumCategories(categoryData), [categoryData]);
  const shareOf = (c) => (total && total.value > 0 && c.value != null ? c.value / total.value : null);
  const limitOf = (c) => (currentMonth && c.tagId ? limits.get(String(c.tagId)) ?? null : null);
  const renderRows = (list) =>
    list.map((c) => (
      <CategoryRow key={c.tagId || c.name} c={c} share={shareOf(c)} limit={limitOf(c)} fmtRowAbs={fmtRowAbs} />
    ));
  const Details = isMobile ? BottomSheet : SideDrawer;
  const detailsProps = isMobile
    ? { testIdPrefix: "where-details" }
    : { testId: "where-details", width: 460 };

  const whenLabel = isSingleCalendarMonth(appliedRange) ? "no mês" : "no período";
  // Sem total único: as moedas lado a lado, nunca a soma só da base nem um zero.
  const totalsByCurrency = useMemo(() => (total ? null : sumByCurrency(categoryData)), [total, categoryData]);
  const totalLabel = total
    ? `${fmtRowAbs(total.value, total.currency)} ${whenLabel}`
    : totalsByCurrency?.length > 1
      ? `${fmtTotals(totalsByCurrency, (v, currency) => fmtAbsIn(v, currency))} ${whenLabel}`
      : null;
  // Qualquer linha que soma moedas pela cotação só aparece com o recibo dela.
  const receipt = categoryData.some((c) => c.converted) ? vm.categoriesReceipt : null;
  const visible = categoryData.slice(0, CARD_ROWS);

  return (
    <Card
      data-testid="where-it-went"
      style={{ padding: isMobile ? "16px 18px" : "20px 22px", display: "flex", flexDirection: "column", gap: isMobile ? 12 : 14, borderRadius: 16 }}
    >
      <div data-testid="where-header" style={{ ...G, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "4px 12px" }}>
        <h2 style={{ margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink, whiteSpace: "nowrap" }}>Para onde foi</h2>
        <span style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          {totalLabel && (
            <span data-testid="where-total" style={{ ...MONEY, fontSize: 13, color: "#4B5563", whiteSpace: "nowrap" }}>{totalLabel}</span>
          )}
          {categoryData.length > 0 && (
            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              style={{ ...G, background: "none", border: "none", padding: 0, fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer" }}
            >
              Detalhes
            </button>
          )}
        </span>
      </div>
      {categoryData.length === 0 ? (
        <CardEmptyWithCta
          icon="📭"
          title="Nenhuma despesa categorizada"
          sub="Assim que você registrar gastos com categoria, elas aparecem aqui."
          primaryLabel="+ Registrar primeiro gasto"
          onPrimary={onNewTx}
          primaryVariant="redLight"
        />
      ) : (
        renderRows(visible)
      )}
      <ConversionReceipt testId="where-receipt" text={receipt} />
      {detailsOpen && (
        <Details title="Para onde foi" onClose={() => setDetailsOpen(false)} {...detailsProps}>
          <div style={{ padding: isMobile ? "4px 16px 16px" : 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {totalLabel && (
              <div data-testid="where-details-total" style={{ ...MONEY, fontSize: 13, color: "#4B5563" }}>{totalLabel}</div>
            )}
            {renderRows(categoryData)}
            <ConversionReceipt testId="where-details-receipt" text={receipt} />
          </div>
        </Details>
      )}
    </Card>
  );
}
