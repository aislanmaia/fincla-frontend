import React from "react";
import { Badge, Card } from "../../components/primitives";
import { Repeat } from "lucide-react";
import { CardEmptyWithCta } from "../shellExtras.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Seção "últimas transações". */
export function RecentTransactionsSection({ vm }) {
  const { fmtRowSgn, recentTransactions, isMobile, onNav, onNewTx } = vm;
  return (
    <Card data-testid="recent-transactions" style={{ overflow: "hidden" }}>
      <div style={{ padding: "16px 20px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `1px solid ${T.border}` }}>
        <span style={{ ...G, fontSize: 16, fontWeight: 600, color: T.ink }}>Últimas transações</span>
        <button onClick={() => onNav("transactions")} style={{ ...G, display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", fontSize: 12, fontWeight: 600, color: T.blue, cursor: "pointer" }}>
          Ver todas
        </button>
      </div>
      {recentTransactions.length === 0 ? (
        <CardEmptyWithCta
          icon="📭"
          title="Nenhuma transação neste mês"
          sub="Suas transações aparecerão aqui conforme forem registradas. Registre receitas, despesas e transferências para acompanhar seu fluxo."
          primaryLabel="+ Nova transação"
          onPrimary={onNewTx}
          secondaryLabel="Ver todas"
          onSecondary={() => onNav("transactions")}
        />
      ) : (
        recentTransactions.map((t, i) => (
          <div key={t.id} data-testid="recent-tx-row" style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12, padding: isMobile ? "10px 14px" : "12px 20px", borderBottom: i < recentTransactions.length - 1 ? `1px solid ${T.border}` : "none", transition: "background 0.1s" }} onMouseEnter={(e) => (e.currentTarget.style.background = T.surfaceHov)} onMouseLeave={(e) => (e.currentTarget.style.background = "")}>
            <div
              data-testid="recent-tx-badge"
              aria-hidden="true"
              style={{ ...G, position: "relative", width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", flexShrink: 0, overflow: "hidden", fontSize: 13, fontWeight: 700, color: t.catColor }}
            >
              {/* Fundo = a própria cor com transparência: vale para qualquer formato de cor, não só #RRGGBB. */}
              <span style={{ position: "absolute", inset: 0, background: t.catColor, opacity: 0.12 }} />
              <span style={{ position: "relative" }}>{t.catInitial}</span>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ ...G, fontSize: 13, fontWeight: 600, color: T.ink, display: "flex", alignItems: "center", gap: 6 }}>
                {t.desc} {t.rec && <Repeat size={10} color={T.blue} />}
                {t.status === "pendente" && <Badge color={T.amber} bg={T.amberLight}>Pendente</Badge>}
              </div>
              <div style={{ ...G, fontSize: 11, color: T.inkMid, marginTop: 1 }}>{t.cat} · {t.date}</div>
            </div>
            <div style={{ ...MONEY, fontSize: 14, fontWeight: 700, color: t.val > 0 ? T.green : T.ink }}>
              {fmtRowSgn(t.val, t.currency)}
            </div>
          </div>
        ))
      )}
    </Card>
  );
}
