import React from "react";
import { AnimNum, Card, PageTitle } from "../../components/primitives";
import { formatMoney } from "../../money/formatMoney.js";
import { UNKNOWN_MONEY } from "../../money/useBaseCurrencyMoney.js";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Visão Geral antes da primeira transação (sem resumo da API ou sem organização). */
export function DashboardEmptyState({ vm }) {
  const { money, periodBadge, isMobile, onNav, onNewTx, extraRecs, onboardingData } = vm;
  const rec = extraRecs && extraRecs[0];
  const orgLabel = onboardingData?.orgNome || "Organização";
  const recValNum = rec ? rec.val : 0;
  const fmtR = (v) => (money.currency ? formatMoney(Math.abs(v), money.currency) : UNKNOWN_MONEY);
  const zeroLabel = money.symbol ? `${money.symbol} 0` : UNKNOWN_MONEY;
  return (
    <div data-testid="dashboard-empty-state" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <PageTitle sans="Visão" serif="Geral" />
        <button
          onClick={onNewTx}
          style={{
            ...G,
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: T.ink,
            color: "#fff",
            border: "none",
            borderRadius: 11,
            padding: "10px 18px",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          + Nova transação
        </button>
      </div>

      {rec ? (
        <>
          <div
            style={{
              background: T.darkBg,
              borderRadius: 16,
              padding: "20px 24px",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: -50,
                right: -50,
                width: 160,
                height: 160,
                borderRadius: "50%",
                background: "rgba(134,239,172,0.07)",
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                ...G,
                fontSize: 11,
                fontWeight: 700,
                color: "rgba(255,255,255,0.4)",
                textTransform: "uppercase",
                letterSpacing: "0.09em",
                marginBottom: 4,
              }}
            >
              Receita mensal registrada
            </div>
            <div
              style={{
                ...MONEY,
                fontSize: isMobile ? 24 : 30,
                fontWeight: 800,
                color: "#86EFAC",
                letterSpacing: "-0.02em",
                lineHeight: 1,
                marginBottom: 5,
              }}
            >
              {money.symbol ? (
                <AnimNum
                  value={recValNum}
                  prefix={`${money.symbol}\u00a0`}
                  style={{
                    ...MONEY,
                    fontSize: isMobile ? 24 : 30,
                    fontWeight: 800,
                    color: "#86EFAC",
                    letterSpacing: "-0.02em",
                  }}
                />
              ) : UNKNOWN_MONEY}
            </div>
            <div style={{ ...G, fontSize: 12, color: "rgba(255,255,255,0.35)", marginBottom: 14 }}>
              {rec.desc} · todo dia {rec.dia}
              {rec.valorTipo === "estimado" ? (
                <span style={{ ...G, fontSize: 11, color: "#FCD34D", marginLeft: 8 }}>
                  ≈ estimado
                </span>
              ) : null}
            </div>
            <div
              style={{
                display: "flex",
                gap: 18,
                flexWrap: "wrap",
                paddingTop: 14,
                borderTop: "1px solid rgba(255,255,255,0.07)",
              }}
            >
              {[
                {
                  label: "Saldo projetado",
                  val: fmtR(recValNum),
                  sub: "sem despesas",
                  color: "#86EFAC",
                },
                {
                  label: "Próximo crédito",
                  val: `dia ${rec.dia}`,
                  sub: "de cada mês",
                  color: "rgba(255,255,255,0.8)",
                },
                {
                  label: "Comprometido fixo",
                  val: zeroLabel,
                  sub: "sem recorrências",
                  color: "rgba(255,255,255,0.45)",
                },
              ].map((k, i) => (
                <div key={i}>
                  <div
                    style={{
                      ...G,
                      fontSize: 11,
                      fontWeight: 700,
                      color: "rgba(255,255,255,0.35)",
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      marginBottom: 3,
                    }}
                  >
                    {k.label}
                  </div>
                  <div style={{ ...MONEY, fontSize: 15, fontWeight: 800, color: k.color }}>
                    {k.val}
                  </div>
                  <div style={{ ...G, fontSize: 11, color: "rgba(255,255,255,0.28)", marginTop: 1 }}>
                    {k.sub}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "repeat(2,1fr)" : "repeat(4,1fr)",
              gap: 10,
            }}
          >
            <Card style={{ padding: "13px 14px", borderColor: T.green, borderWidth: 1.5 }}>
              <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.green, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Receita do mês
              </div>
              <div style={{ ...MONEY, fontSize: 18, fontWeight: 800, color: T.green, marginBottom: 3 }}>
                {fmtR(recValNum)}
              </div>
              <div style={{ ...G, fontSize: 11, color: T.green }}>registrada ✓</div>
            </Card>
            <Card style={{ padding: "13px 14px", background: "#FAFAF9" }}>
              <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Gastos
              </div>
              <div style={{ ...MONEY, fontSize: 18, fontWeight: 800, color: T.inkGhost, marginBottom: 5 }}>
                {zeroLabel}
              </div>
              <button onClick={onNewTx} style={{ ...G, background: T.redLight, color: T.red, border: "none", borderRadius: 7, padding: "5px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                + Registrar
              </button>
            </Card>
            <Card style={{ padding: "13px 14px", background: "#FAFAF9" }}>
              <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Sobra do período
              </div>
              <div style={{ ...MONEY, fontSize: 18, fontWeight: 800, color: T.inkGhost, marginBottom: 3 }}>
                —
              </div>
              <div style={{ ...G, fontSize: 11, color: T.inkLight }}>após transações</div>
            </Card>
            <Card style={{ padding: "13px 14px", background: "#FAFAF9" }}>
              <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Saúde
              </div>
              <div style={{ fontSize: 18, margin: "4px 0" }}>⚪</div>
              <div style={{ ...G, fontSize: 11, color: T.inkLight }}>sem dados</div>
            </Card>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 280px", gap: 14 }}>
            <Card style={{ padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>Ritmo de gastos</div>
                <div style={{ ...G, fontSize: 11, fontWeight: 600, color: T.inkLight, background: T.grayLight, borderRadius: 99, padding: "3px 9px" }}>
                  {periodBadge}
                </div>
              </div>
              <div style={{ background: T.bg, borderRadius: 10, padding: "10px 10px 0", marginBottom: 12, position: "relative", overflow: "hidden", height: 80 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 60, filter: "blur(2px)", opacity: 0.15, pointerEvents: "none" }}>
                  {[32, 54, 41, 72, 46, 63, 37, 85, 53, 67].map((h, i) => (
                    <div key={i} style={{ flex: 1, borderRadius: "2px 2px 0 0", background: T.ink, height: `${h}%` }} />
                  ))}
                </div>
                <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                  <span style={{ fontSize: 14 }}>📊</span>
                  <span style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid }}>
                    Desbloqueado com a primeira transação
                  </span>
                </div>
              </div>
              <button onClick={onNewTx} style={{ ...G, width: "100%", background: T.redLight, color: T.red, border: "none", borderRadius: 9, padding: "9px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                + Registrar primeira transação
              </button>
            </Card>
            <Card style={{ padding: 16, display: "flex", flexDirection: "column" }}>
              <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink, marginBottom: 12 }}>Insight do mês</div>
              <div style={{ flex: 1, background: T.bg, borderRadius: 10, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 8, marginBottom: 12 }}>
                <div style={{ fontSize: 26 }}>🔮</div>
                <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>Sem dados ainda</div>
                <div style={{ ...G, fontSize: 11, color: T.inkLight, lineHeight: 1.6, maxWidth: 160 }}>
                  Aparece após a primeira transação do mês.
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                <button onClick={() => onNav("planning", { area: "budgets" })} style={{ ...G, width: "100%", background: T.blueLight, color: T.blue, border: "none", borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  📋 Criar orçamento
                </button>
                <button onClick={() => onNav("planning", { area: "goals" })} style={{ ...G, width: "100%", background: T.purpleLight, color: T.purple, border: "none", borderRadius: 9, padding: "8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  🎯 Definir meta
                </button>
              </div>
            </Card>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 280px", gap: 14 }}>
            <Card style={{ overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px 10px" }}>
                <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>Transações recentes</div>
                <div style={{ ...G, fontSize: 11, color: T.inkLight }}>nenhuma ainda</div>
              </div>
              <div style={{ height: 1, background: T.border }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", borderBottom: `1px solid ${T.border}` }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, background: T.greenLight, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>
                  💼
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ ...G, fontSize: 12, fontWeight: 600, color: T.ink }}>{rec.desc}</div>
                  <div style={{ ...G, fontSize: 11, color: T.inkLight }}>
                    Renda · Pix · dia {String(rec.dia).padStart(2, "0")}/04
                    <span style={{ ...G, fontSize: 11, fontWeight: 700, background: T.grayLight, color: T.inkMid, borderRadius: 99, padding: "1px 7px", marginLeft: 6 }}>
                      agendado
                    </span>
                  </div>
                </div>
                <div style={{ ...MONEY, fontSize: 13, fontWeight: 700, color: T.green }}>
                  +{fmtR(recValNum)}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px 20px", gap: 10, textAlign: "center" }}>
                <div style={{ fontSize: 20 }}>📭</div>
                <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>Nenhuma despesa ainda</div>
                <div style={{ ...G, fontSize: 11, color: T.inkLight, maxWidth: 220, lineHeight: 1.6 }}>
                  Suas transações aparecerão aqui conforme forem registradas.
                </div>
                <button onClick={onNewTx} style={{ ...G, background: T.redLight, color: T.red, border: "none", borderRadius: 9, padding: "7px 16px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  + Registrar primeiro gasto
                </button>
              </div>
            </Card>
            <Card style={{ padding: "14px 16px" }}>
              <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink, marginBottom: 12 }}>Próximos vencimentos</div>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
                <div style={{ background: T.greenLight, borderRadius: 7, padding: "3px 7px", textAlign: "center", flexShrink: 0 }}>
                  <div style={{ ...MONEY, fontSize: 13, fontWeight: 800, color: T.green }}>{String(rec.dia).padStart(2, "0")}</div>
                  <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.green, textTransform: "uppercase", letterSpacing: "0.06em" }}>ABR</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ ...G, fontSize: 11, fontWeight: 600, color: T.ink }}>{rec.desc}</div>
                  <div style={{ ...G, fontSize: 11, color: T.inkMid }}>Pix · recorrente</div>
                </div>
                <div style={{ ...MONEY, fontSize: 11, fontWeight: 700, color: T.green }}>
                  +{fmtR(recValNum)}
                </div>
              </div>
              <div style={{ background: T.bg, border: `1.5px dashed ${T.border}`, borderRadius: 9, padding: 12, textAlign: "center" }}>
                <div style={{ ...G, fontSize: 11, color: T.inkLight, lineHeight: 1.6, marginBottom: 8 }}>
                  Registre despesas fixas para ver boletos e assinaturas aqui.
                </div>
                <button onClick={() => onNav("recurring")} style={{ ...G, width: "100%", background: "none", color: T.inkMid, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px", fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
                  + Adicionar recorrência
                </button>
              </div>
            </Card>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 16px" }}>
            <div style={{ fontSize: 18, flexShrink: 0 }}>💡</div>
            <div style={{ flex: 1 }}>
              <div style={{ ...G, fontSize: 13, fontWeight: 600, color: T.ink, marginBottom: 2 }}>
                Sua receita já está em Recorrências
              </div>
              <div style={{ ...G, fontSize: 12, color: T.inkMid, lineHeight: 1.6 }}>
                {rec.desc} aparece na tela de Recorrências. Você pode editar o valor ou adicionar outras entradas e despesas fixas.
              </div>
            </div>
            <button onClick={() => onNav("recurring")} style={{ ...G, padding: "7px 12px", borderRadius: 9, border: `1px solid ${T.border}`, background: T.surface, fontSize: 12, fontWeight: 600, color: T.inkMid, cursor: "pointer", flexShrink: 0 }}>
              Ver →
            </button>
          </div>
        </>
      ) : (
        <>
          <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: "28px 24px", textAlign: "center" }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>✦</div>
            <div style={{ ...G, fontSize: 18, fontWeight: 800, color: T.ink, marginBottom: 8 }}>
              Olá, {orgLabel}!
            </div>
            <div style={{ ...G, fontSize: 14, color: T.inkMid, lineHeight: 1.7, maxWidth: 380, margin: "0 auto 20px" }}>
              O dashboard nasce aqui. Comece registrando sua primeira transação — receita ou despesa.
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={onNewTx} style={{ ...G, background: T.ink, color: "#fff", border: "none", borderRadius: 11, padding: "11px 22px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                + Nova transação
              </button>
              <button onClick={() => onNav("recurring")} style={{ ...G, background: "none", color: T.inkMid, border: `1px solid ${T.border}`, borderRadius: 11, padding: "11px 22px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Recorrências
              </button>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, background: T.blueLight, border: `1px solid ${T.blue}22`, borderRadius: 10, padding: "11px 13px" }}>
            <span style={{ fontSize: 16, flexShrink: 0 }}>💡</span>
            <div style={{ flex: 1 }}>
              <div style={{ ...G, fontSize: 12, fontWeight: 700, color: T.ink, marginBottom: 2 }}>
                Registre sua receita mensal
              </div>
              <div style={{ ...G, fontSize: 11, color: T.inkMid, lineHeight: 1.55 }}>
                Em Recorrências, adicione seu salário ou renda. O dashboard mostrará projeções reais desde o início.
              </div>
            </div>
            <button onClick={() => onNav("recurring")} style={{ ...G, fontSize: 11, fontWeight: 700, color: T.blue, background: "none", border: "none", cursor: "pointer", flexShrink: 0 }}>
              Ir →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
