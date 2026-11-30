import React, { useEffect, useMemo } from "react";
import { Badge, Card } from "../../components/primitives";
import { SkelBlock, SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { SectionError } from "./SectionError.jsx";
import { readShape, writeShape } from "./dashboardShape.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { Repeat } from "lucide-react";
import { CardEmptyWithCta } from "../shellExtras.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { touchHeight } from "./touchTarget.js";
import { isPlainClick, transactionsHref, transactionsNavForRange } from "./overviewAlertsView.js";

/** Seção "últimas transações". */
export function RecentTransactionsSection({ vm }) {
  const { fmtRowSgn, recentTransactions, isMobile, onNav, onNewTx, organizationId, refetch } = vm;
  const sideX = isMobile ? 18 : 22;
  const avatar = isMobile ? 32 : 34;
  // "Ver todas" abre os Lançamentos NO período que a Visão Geral mostra (o mesmo recorte de "Para onde foi").
  const range = vm.labelRange ?? vm.appliedRange;
  const allOpts = transactionsNavForRange(range);
  const status = vm.sections?.recent ?? "ready";
  const phase = useSkeletonGate(status === "loading", "recent");
  const skeleton = status === "loading" || phase === "blank" || phase === "skeleton";
  const shapeRows = useMemo(() => readShape(vm.shapeOrgId ?? organizationId).recentRows, [vm.shapeOrgId, organizationId]);
  useEffect(() => {
    if (organizationId && !skeleton && status === "ready") writeShape(organizationId, { recentRows: recentTransactions.length });
  }, [organizationId, skeleton, status, recentTransactions.length]);
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? organizationId, `recent${isMobile ? "-m" : ""}`, { skeleton, hidden: phase === "blank" });
  return (
    <Card
      data-testid={skeleton ? "recent-transactions-skeleton" : "recent-transactions"}
      aria-busy={skeleton || vm.isRefreshing ? "true" : undefined}
      style={{ overflow: "hidden", minWidth: 0, padding: isMobile ? "6px 0" : "8px 0 4px", borderRadius: 16, boxShadow: "none", ...vm.dimStyle, minHeight: skeleton ? minHeight : undefined }}
    >
      {sentinel}
      <div data-testid="recent-tx-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: isMobile ? "10px 18px 6px" : "12px 22px 8px" }}>
        <h2 style={{ ...G, margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink }}>Últimas transações</h2>
        <a
          href={transactionsHref(allOpts)}
          onClick={(ev) => {
            if (!isPlainClick(ev)) return;
            ev.preventDefault();
            onNav("transactions", allOpts);
          }}
          style={{ ...G, textDecoration: "none", fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer", ...(isMobile ? touchHeight(17) : null) }}
        >
          Ver todas
        </a>
      </div>
      {skeleton ? (
        <SkelPhase.Provider value={phase}>
          {Array.from({ length: Math.max(1, shapeRows) }, (_, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: `${isMobile ? 10 : 12}px ${sideX}px`, borderTop: `1px solid ${T.grayLight}`, minHeight: isMobile ? 44 : undefined, boxSizing: "content-box" }}>
              <SkelBlock width={avatar} height={avatar} radius={isMobile ? 9 : 10} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ ...G, fontSize: 14, fontWeight: 600 }}><SkelText sample="Mercado do bairro" /></div>
                <div style={{ ...G, fontSize: 12 }}><SkelText sample="Alimentação · 10/04" /></div>
              </div>
              <div style={{ ...MONEY, fontSize: 14, fontWeight: 600 }}><SkelText sample="000,00" /></div>
            </div>
          ))}
        </SkelPhase.Provider>
      ) : status === "error" ? (
        <div style={{ padding: `10px ${sideX}px`, borderTop: `1px solid ${T.grayLight}` }}>
          <SectionError text="Não foi possível carregar as últimas transações." onRetry={vm.retry?.recent ?? refetch} minHeight={Math.max(1, shapeRows) * 59 - 24} />
        </div>
      ) : recentTransactions.length === 0 ? (
        <CardEmptyWithCta
          icon="📭"
          title="Nenhuma transação neste mês"
          sub="Suas transações aparecerão aqui conforme forem registradas. Registre receitas, despesas e transferências para acompanhar seu fluxo."
          primaryLabel="+ Nova transação"
          onPrimary={onNewTx}
          secondaryLabel="Ver todas"
          onSecondary={() => onNav("transactions", allOpts)}
        />
      ) : (
        <div className={phase === "enter" ? "fincla-data-in" : undefined}>
        {recentTransactions.map((t) => (
          <div key={t.id} data-testid="recent-tx-row" style={{ display: "flex", alignItems: "center", gap: 12, padding: `${isMobile ? 10 : 12}px ${sideX}px`, borderTop: `1px solid ${T.grayLight}`, minHeight: isMobile ? 44 : undefined, boxSizing: "content-box", transition: "background 0.1s" }} onMouseEnter={(e) => (e.currentTarget.style.background = T.surfaceHov)} onMouseLeave={(e) => (e.currentTarget.style.background = "")}>
            <div
              data-testid="recent-tx-badge"
              aria-hidden="true"
              style={{ ...G, position: "relative", width: avatar, height: avatar, borderRadius: isMobile ? 9 : 10, display: "grid", placeItems: "center", flexShrink: 0, overflow: "hidden", fontSize: isMobile ? 12 : 13, fontWeight: 700, color: t.catColor }}
            >
              {/* Fundo = a própria cor com transparência: vale para qualquer formato de cor, não só #RRGGBB. */}
              <span style={{ position: "absolute", inset: 0, background: t.catColor, opacity: 0.12 }} />
              <span style={{ position: "relative" }}>{t.catInitial}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div data-testid="recent-tx-desc" style={{ ...G, fontSize: 14, fontWeight: 600, color: T.ink, display: "flex", alignItems: "center", gap: 6 }}>
                {t.desc} {t.rec && <Repeat size={10} color={T.blue} />}
                {t.status === "pendente" && <Badge color={T.amber} bg={T.amberLight}>Pendente</Badge>}
              </div>
              <div data-testid="recent-tx-meta" style={{ ...G, fontSize: 12, color: T.inkGhost }}>{t.cat} · {t.date}</div>
            </div>
            <div data-testid="recent-tx-amount" style={{ ...MONEY, fontSize: 14, fontWeight: 600, color: t.val > 0 ? T.green : T.ink }}>
              {fmtRowSgn(t.val, t.currency)}
            </div>
          </div>
        ))}
        </div>
      )}
    </Card>
  );
}
