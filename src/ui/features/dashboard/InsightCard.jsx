import React from "react";
import { Card } from "../../components/primitives";
import { ChevronRight, Sparkles } from "lucide-react";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Card de insight ao lado do card principal. */
export function InsightCard({ vm }) {
  const { fmtAbs, exp, apiFailedNoSummary, showNeutralLiveHero, refetch, measuresAgainstDeclared, mood, moodActions, InsightIcon, expectedByNow, insightBody, isMobile, onNav, onNewTx } = vm;
  return (
    showNeutralLiveHero ? (
      <Card style={{ padding: isMobile ? 14 : 20, background: T.bg, border: `1px solid ${T.border}`, boxShadow: "none" }}>
        <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink, marginBottom: 12 }}>Insight do mês</div>
        <div style={{ background: T.surface, borderRadius: 10, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 8, marginBottom: 12 }}>
          <div style={{ fontSize: 26 }}>🔮</div>
          <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>{apiFailedNoSummary ? "Insights indisponíveis" : "Sem dados ainda"}</div>
          <div style={{ ...G, fontSize: 11, color: T.inkLight, lineHeight: 1.6, maxWidth: 200 }}>
            {apiFailedNoSummary
              ? "Quando a API responder, você verá ritmo e sugestões aqui."
              : "Aparece após a primeira transação do mês."}
          </div>
        </div>
        {apiFailedNoSummary ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <button
              type="button"
              onClick={() => refetch()}
              style={{ ...G, width: "100%", background: T.ink, color: "#fff", border: "none", borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={onNewTx}
              style={{ ...G, width: "100%", background: "none", color: T.inkMid, border: `1px solid ${T.border}`, borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
            >
              + Nova transação
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <button type="button" onClick={() => onNav("planning", { area: "budgets" })} style={{ ...G, width: "100%", background: T.blueLight, color: T.blue, border: "none", borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              📋 Criar orçamento
            </button>
            <button type="button" onClick={() => onNav("planning", { area: "goals" })} style={{ ...G, width: "100%", background: T.purpleLight, color: T.purple, border: "none", borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              🎯 Definir meta
            </button>
          </div>
        )}
      </Card>
    ) : (
      <Card style={{ padding: isMobile ? 14 : 20, background: mood.insightBg, border: `1px solid ${mood.insightBorder}`, boxShadow: "none", transition: "all 0.8s" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <InsightIcon size={13} color={mood.kicker} />
            <span style={{ ...G, fontSize: 11, fontWeight: 700, color: mood.kicker, letterSpacing: "0.08em" }}>
              INSIGHT
            </span>
          </div>
          <Sparkles size={12} color={mood.kicker} style={{ opacity: 0.5 }} />
        </div>

        {/* issue #87 — CORREÇÃO: idem ao comentário acima — medição real mostrou
            que estas duas linhas (número corpo 23 + rótulo) também só se
            espremiam, sem estourar o card. `flexWrap: "wrap"` melhora a
            legibilidade num rótulo comprido lado a lado com o número, mas o
            estouro real da #87 estava na legenda da composição (comentário
            perto de `compositionSlices.map`), não aqui. */}
        <div data-testid="dashboard-insight-quantias">
          <div style={{ display: "flex", alignItems: "baseline", gap: 9, marginBottom: 3, flexWrap: "wrap" }}>
            <span style={{ ...MONEY, fontSize: 23, fontWeight: 700, color: mood.headlineColor, lineHeight: 1, transition: "color 0.18s" }}>
              {fmtAbs(exp)}
            </span>
            <span style={{ ...G, fontSize: 12, color: T.inkMid }}>gastos no período</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 9, marginBottom: 12, flexWrap: "wrap" }}>
            <span style={{ ...MONEY, fontSize: 23, fontWeight: 700, color: T.inkGhost, lineHeight: 1 }}>
              {fmtAbs(expectedByNow)}
            </span>
            <span style={{ ...G, fontSize: 12, color: T.inkMid }}>
              {measuresAgainstDeclared ? "seria o ritmo linear da renda declarada" : "seria o ritmo linear da receita"}
            </span>
          </div>
        </div>

        <p style={{ ...G, fontSize: 13, lineHeight: 1.6, color: T.inkMid, marginBottom: 16 }}>
          {insightBody}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {moodActions.map(({ label, Icon: ActionIcon, nav, navOpts }) => (
            <button key={label} type="button" onClick={() => onNav?.(nav, navOpts)} style={{ ...G, display: "flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.7)", border: `1px solid ${mood.insightBorder}`, borderRadius: 9, padding: "7px 11px", fontSize: 12, color: mood.kicker, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
              <ActionIcon size={12} color={mood.kicker} /> {label}
              <ChevronRight size={11} style={{ marginLeft: "auto" }} />
            </button>
          ))}
        </div>
      </Card>
    )
  );
}
