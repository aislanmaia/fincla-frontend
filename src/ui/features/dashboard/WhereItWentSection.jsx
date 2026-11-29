import React, { useMemo, useState } from "react";
import { Card } from "../../components/primitives";
import { SideDrawer } from "../../components/SideDrawer";
import { BottomSheet } from "../../components/BottomSheet";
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

function isSingleCalendarMonth(range) {
  if (!range?.start || !range?.end) return false;
  return range.start.slice(0, 7) === range.end.slice(0, 7) && range.start.endsWith("-01");
}

/** Valor inteiro ("R$ 333"), como na grade do celular. */
function roundedMoney(c, fmtRowAbs) {
  if (c.value == null) return c.byCurrency ? fmtTotals(c.byCurrency, fmtRowAbs) : fmtRowAbs(null);
  return fmtRowAbs(Math.round(c.value), c.currency).replace(/,0+$/, "");
}

function CategoryRow({ c, share, limit, fmtRowAbs }) {
  const pct = share != null ? Math.round(share * 100) : null;
  // Limite só para linha com número, na mesma moeda do orçamento.
  const showLimit = Boolean(limit) && c.value != null && (c.currency == null || limit.currency == null || c.currency === limit.currency);
  return (
    <div data-testid="where-row" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ ...G, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: T.ink }}>
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{c.name}</span>
        {" "}
        <span style={{ ...MONEY, textAlign: "right", whiteSpace: "nowrap" }}>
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

/** Celular: barra empilhada com as fatias e grade de 2 colunas (cor, nome, valor inteiro). */
function MobileSummary({ rows, shareOf, fmtRowAbs }) {
  const segs = rows.filter((c) => shareOf(c) != null);
  return (
    <>
      {segs.length > 0 && (
        <div data-testid="where-stack" style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", gap: 2 }}>
          {segs.map((c) => (
            <div key={c.tagId || c.name} data-testid="where-stack-seg" style={{ width: `${shareOf(c) * 100}%`, background: c.color }} />
          ))}
        </div>
      )}
      <div data-testid="where-chips" style={{ ...G, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px 12px", fontSize: 13, color: T.ink }}>
        {rows.map((c) => (
          <div key={c.tagId || c.name} data-testid="where-chip" style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: c.color, flex: "none" }} />
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
            {" "}
            <b style={{ ...MONEY, fontWeight: 700 }}>{roundedMoney(c, fmtRowAbs)}</b>
          </div>
        ))}
      </div>
    </>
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

  const totalLabel = total
    ? `${fmtRowAbs(total.value, total.currency)} ${isSingleCalendarMonth(appliedRange) ? "no mês" : "no período"}`
    : null;
  const visible = categoryData.slice(0, CARD_ROWS);

  return (
    <Card
      data-testid="where-it-went"
      style={{ padding: isMobile ? "16px 18px" : "20px 22px", display: "flex", flexDirection: "column", gap: isMobile ? 12 : 14, borderRadius: 16 }}
    >
      <div data-testid="where-header" style={{ ...G, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "4px 12px" }}>
        <h2 style={{ margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink, whiteSpace: "nowrap" }}>Para onde foi</h2>
        <span style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          {!isMobile && totalLabel && (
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
      ) : isMobile ? (
        <MobileSummary rows={visible} shareOf={shareOf} fmtRowAbs={fmtRowAbs} />
      ) : (
        renderRows(visible)
      )}
      {detailsOpen && (
        <Details title="Para onde foi" onClose={() => setDetailsOpen(false)} {...detailsProps}>
          <div style={{ padding: isMobile ? "4px 16px 16px" : 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {totalLabel && (
              <div data-testid="where-details-total" style={{ ...MONEY, fontSize: 13, color: "#4B5563" }}>{totalLabel}</div>
            )}
            {renderRows(categoryData)}
          </div>
        </Details>
      )}
    </Card>
  );
}
