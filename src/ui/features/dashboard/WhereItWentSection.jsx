import React, { useEffect, useMemo, useState } from "react";
import { Card } from "../../components/primitives";
import { SkelBlock, SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { SideDrawer } from "../../components/SideDrawer";
import { BottomSheet } from "../../components/BottomSheet";
import { fmtTotals } from "../consultant/consultantCurrency.js";
import { CardEmptyWithCta } from "../shellExtras.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { isCurrentCalendarMonth, useCategoryBudgetsState } from "./useCategoryBudgets.js";
import { SectionError } from "./SectionError.jsx";
import { readShape, writeShape } from "./dashboardShape.js";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { useSectionHeight } from "./useSectionHeight.jsx";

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

/** Mesma linha da categoria (nome, valor, barra de 8 px), cinza. */
function CategoryRowSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ ...G, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
        <span><SkelText sample="Alimentação" /></span>
        <span style={{ ...MONEY, textAlign: "right" }}><SkelText sample="000,00 de 000,00" /></span>
      </div>
      <SkelBlock height={8} radius={999} />
    </div>
  );
}

/** Celular: a mesma barra empilhada e a mesma grade de 2 colunas, cinza. */
function MobileSummarySkeleton({ rows }) {
  return (
    <>
      <SkelBlock height={10} radius={999} />
      <div style={{ ...G, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px 12px", fontSize: 13 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span style={{ width: 8, height: 8, flex: "none" }} />
            <span style={{ flex: 1, minWidth: 0 }}><SkelText sample="Alimentação" /></span>
            <b style={{ ...MONEY, fontWeight: 700 }}><SkelText sample="333" /></b>
          </div>
        ))}
      </div>
    </>
  );
}

function CategoryRow({ c, share, limit, fmtRowAbs }) {
  const pct = share != null ? Math.round(share * 100) : null;
  // Limite só para linha com número, na mesma moeda do orçamento.
  const showLimit = Boolean(limit) && c.value != null && (c.currency == null || limit.currency == null || c.currency === limit.currency);
  return (
    <div data-testid="where-row" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ ...G, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: T.ink }}>
        <span>{c.name}</span>
        {" "}
        <span style={{ ...MONEY, textAlign: "right" }}>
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
  const { fmtRowAbs, categoryData, labelRange, appliedRange: selectedRange, organizationId, apiDataEnabled, isMobile, onNewTx, refetch } = vm;
  const appliedRange = labelRange ?? selectedRange;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const currentMonth = isCurrentCalendarMonth(appliedRange);
  const { limits, loaded: limitsLoaded } = useCategoryBudgetsState({ organizationId, enabled: Boolean(apiDataEnabled) && currentMonth, token: vm.transactionsRefreshToken });
  // Só sai do esqueleto com os limites na mão (ou quando não se aplicam): "de R$ 500,00" não entra depois.
  const baseStatus = vm.sections?.where ?? "ready";
  const status = baseStatus === "ready" && currentMonth && apiDataEnabled && !limitsLoaded ? "loading" : baseStatus;
  const phase = useSkeletonGate(status === "loading", "where");
  const skeleton = status === "loading" || phase === "blank" || phase === "skeleton";
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? organizationId, `where${isMobile ? "-m" : ""}`, { skeleton, hidden: phase === "blank" });
  const shapeRows = useMemo(() => readShape(vm.shapeOrgId ?? organizationId).whereRows, [vm.shapeOrgId, organizationId]);  const visibleCount = Math.min(categoryData.length, CARD_ROWS);
  useEffect(() => {
    if (organizationId && !skeleton && status === "ready") writeShape(organizationId, { whereRows: visibleCount });
  }, [organizationId, skeleton, status, visibleCount]);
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
      data-testid={skeleton ? "where-it-went-skeleton" : "where-it-went"}
      aria-busy={skeleton ? "true" : undefined}
      style={{ padding: isMobile ? "16px 18px" : "20px 22px", display: "flex", flexDirection: "column", gap: isMobile ? 12 : 14, borderRadius: 16, minWidth: 0, minHeight: skeleton ? minHeight : undefined }}
    >
      {sentinel}
      <div data-testid="where-header" style={{ ...G, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink }}>Para onde foi</h2>
        <span style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          {!isMobile && skeleton && (
            <SkelPhase.Provider value={phase}><span style={{ ...MONEY, fontSize: 13 }}><SkelText sample="0.000,00 no mês" /></span></SkelPhase.Provider>
          )}
          {!isMobile && !skeleton && totalLabel && (
            <span data-testid="where-total" style={{ ...MONEY, fontSize: 13, color: "#4B5563" }}>{totalLabel}</span>
          )}
          {!skeleton && categoryData.length > 0 && (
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
      {skeleton ? (
        <SkelPhase.Provider value={phase}>
          {isMobile ? <MobileSummarySkeleton rows={Math.max(1, shapeRows)} /> : Array.from({ length: Math.max(1, shapeRows) }, (_, i) => <CategoryRowSkeleton key={i} />)}
        </SkelPhase.Provider>
      ) : status === "error" ? (
        <SectionError text="Não foi possível carregar os gastos por categoria." onRetry={vm.retry?.where ?? refetch} minHeight={shapeRows * 40} />
      ) : categoryData.length === 0 ? (
        <CardEmptyWithCta
          icon="📭"
          title="Nenhuma despesa categorizada"
          sub="Assim que você registrar gastos com categoria, elas aparecem aqui."
          primaryLabel="+ Registrar primeiro gasto"
          onPrimary={onNewTx}
          primaryVariant="redLight"
        />
      ) : isMobile ? (
        <div className={phase === "enter" ? "fincla-data-in" : undefined} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <MobileSummary rows={visible} shareOf={shareOf} fmtRowAbs={fmtRowAbs} />
        </div>
      ) : (
        <div className={phase === "enter" ? "fincla-data-in" : undefined} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {renderRows(visible)}
        </div>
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
