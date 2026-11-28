import React, { useMemo, useState } from "react";
import { Card } from "../../components/primitives";
import { SideDrawer } from "../../components/SideDrawer";
import { BottomSheet } from "../../components/BottomSheet";
import { fmtTotals } from "../consultant/consultantCurrency.js";
import { CardEmptyWithCta } from "../shellExtras.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { isCurrentCalendarMonth, useCategoryBudgets } from "./useCategoryBudgets.js";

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

function isSingleCalendarMonth(range) {
  if (!range?.start || !range?.end) return false;
  return range.start.slice(0, 7) === range.end.slice(0, 7) && range.start.endsWith("-01");
}

function CategoryRow({ c, share, limit, fmtRowAbs }) {
  const pct = share != null ? Math.round(share * 100) : null;
  const sameCurrency = limit && (c.currency == null || limit.currency == null || c.currency === limit.currency);
  return (
    <div data-testid="where-row" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 5 }}>
        <span style={{ ...G, fontSize: 13, fontWeight: 500, color: T.ink }}>{c.name}</span>
        {" "}
        <span style={{ ...MONEY, fontSize: 12, color: T.inkMid, textAlign: "right" }}>
          <span style={{ fontWeight: 700, color: T.ink }}>
            {c.value == null && c.byCurrency ? fmtTotals(c.byCurrency, fmtRowAbs) : fmtRowAbs(c.value, c.currency)}
          </span>
          {sameCurrency && <> de {fmtRowAbs(limit.amount, limit.currency ?? c.currency)}</>}
          {pct != null && <> · {pct}%</>}
        </span>
      </div>
      <div style={{ height: 6, background: T.grayLight, borderRadius: 99 }}>
        {share != null && <div style={{ width: `${Math.max(share * 100, 2)}%`, height: "100%", background: c.color, borderRadius: 99 }} />}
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

  return (
    <Card data-testid="where-it-went" style={{ padding: 18 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
        <div style={{ ...G, fontSize: 14, fontWeight: 700, color: T.ink }}>Para onde foi</div>
        {total && (
          <span data-testid="where-total" style={{ ...MONEY, fontSize: 12, color: T.inkMid }}>
            {fmtRowAbs(total.value, total.currency)} {isSingleCalendarMonth(appliedRange) ? "no mês" : "no período"}
          </span>
        )}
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
        <>
          {renderRows(categoryData.slice(0, CARD_ROWS))}
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            style={{ ...G, background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 600, color: T.blue, cursor: "pointer" }}
          >
            Detalhes
          </button>
        </>
      )}
      {detailsOpen && (
        <Details title="Para onde foi" onClose={() => setDetailsOpen(false)} {...detailsProps}>
          <div style={{ padding: isMobile ? "4px 16px 16px" : 20 }}>
            {total && (
              <div style={{ ...MONEY, fontSize: 12, color: T.inkMid, marginBottom: 14 }}>
                {fmtRowAbs(total.value, total.currency)} {isSingleCalendarMonth(appliedRange) ? "no mês" : "no período"}
              </div>
            )}
            {renderRows(categoryData)}
          </div>
        </Details>
      )}
    </Card>
  );
}
