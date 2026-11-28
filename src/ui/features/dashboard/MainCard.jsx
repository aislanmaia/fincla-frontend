import React from "react";
import { Card, InfoTip } from "../../components/primitives";
import { AccountBalancesNote } from "./AccountBalancesBreakdown.jsx";
import { SALDO_EM_CONTA_TOOLTIP } from "./useDashboardModel.js";
import { GoalReserveBreakdown } from "../goals/GoalReserveBreakdown.jsx";
import { T } from "../../tokens";
import { G, S, MONEY } from "../../typography";

/** Seção "card principal": saldo em conta + resultado do período + composição. */
export function MainCard({ vm }) {
  const { organizationId, transactionsRefreshToken, fmtAbs, fmtSgn, reserve, inc, exp, apiFailedNoSummary, showNeutralLiveHero, refetch, measuresAgainstDeclared, timePct, mood, moodGreetingText, kpiPeriodPhrase, committedToCome, usedAmt, barIsIncomeSplit, barTotal, compositionSlices, accountHeadline, balancesSlot, setBalancesSlot, MoodIcon, spentOfIncomePct, balance, isMobile, onNav, onNewTx } = vm;
  return (
    showNeutralLiveHero ? (
      <Card style={{ padding: 22 }}>
        {apiFailedNoSummary ? (
          <>
            <div style={{ fontSize: 28, marginBottom: 10, lineHeight: 1 }}>⚠️</div>
            <div style={{ ...G, fontSize: 16, fontWeight: 800, color: T.ink, marginBottom: 8 }}>Dados do mês indisponíveis</div>
            <div style={{ ...G, fontSize: 13, color: T.inkMid, lineHeight: 1.6, marginBottom: 18 }}>
              Não foi possível buscar o resumo na API. Verifique a conexão ou tente de novo em instantes.
            </div>
            {/* O saldo em conta vem de outro endpoint. Se ELE respondeu, é o único
                número confiável da tela neste estado — esconder seria desperdiçar
                a independência das fontes que a #S2 introduziu de propósito. */}
            {accountHeadline.available ? (
              <div data-testid="dashboard-headline-saldo-conta" style={{ borderTop: `1px solid ${T.border}`, paddingTop: 14, marginBottom: 18 }}>
                <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
                  {accountHeadline.label ?? "Saldo em conta"}
                  {accountHeadline.tooltip ? <InfoTip width={280} text={accountHeadline.tooltip} /> : null}
                </div>
                <div style={{ ...MONEY, fontWeight: 600, fontSize: isMobile ? "2rem" : "2.35rem", lineHeight: 1.05, color: accountHeadline.negative ? T.red : T.ink, letterSpacing: "-1px", marginBottom: 4 }}>
                  {accountHeadline.value}
                </div>
                <AccountBalancesNote prefix={accountHeadline.notePrefix} accountCount={accountHeadline.accountCount} isMobile={isMobile} organizationId={organizationId} refreshKey={transactionsRefreshToken} />
                <GoalReserveBreakdown view={reserve} />
              </div>
            ) : null}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => refetch()}
                style={{
                  ...G,
                  background: T.ink,
                  color: "#fff",
                  border: "none",
                  borderRadius: 11,
                  padding: "11px 22px",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={onNewTx}
                style={{
                  ...G,
                  background: "none",
                  color: T.inkMid,
                  border: `1px solid ${T.border}`,
                  borderRadius: 11,
                  padding: "11px 22px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                + Nova transação
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Mesmo sem resumo do período (backend fora) ou sem lançamento
                algum, "quanto eu tenho" continua tendo resposta: o saldo em
                conta vem de outro endpoint. Antes da opção D esse número vivia
                num KPI que sobrevivia à queda do resumo; ao subir para o
                headline ele precisa sobreviver aqui também, senão a tela mais
                degradada é justamente a que esconde o único dado que ela tem. */}
            <div data-testid="dashboard-headline-saldo-conta" style={{ marginBottom: 18 }}>
              <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
                {accountHeadline.label ?? "Saldo em conta"}
                {accountHeadline.tooltip ? <InfoTip width={280} text={accountHeadline.tooltip} /> : null}
              </div>
              <div style={{ ...MONEY, fontWeight: 600, fontSize: isMobile ? "2rem" : "2.35rem", lineHeight: 1.05, color: accountHeadline.negative ? T.red : T.ink, letterSpacing: "-1px", marginBottom: 4 }}>
                {accountHeadline.value}
              </div>
              <AccountBalancesNote prefix={accountHeadline.notePrefix} accountCount={accountHeadline.accountCount} isMobile={isMobile} organizationId={organizationId} refreshKey={transactionsRefreshToken} />
              <GoalReserveBreakdown view={reserve} />
            </div>
            <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkLight, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>{kpiPeriodPhrase}</div>
            <div style={{ ...G, fontSize: 13, color: T.inkMid, marginBottom: 18, lineHeight: 1.55 }}>
              Nenhum lançamento neste mês. Sem receitas nem despesas no período — registre uma transação ou configure recorrências para ver saldo e ritmo aqui.
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={onNewTx}
                style={{
                  ...G,
                  background: T.ink,
                  color: "#fff",
                  border: "none",
                  borderRadius: 11,
                  padding: "11px 22px",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                + Nova transação
              </button>
              <button
                type="button"
                onClick={() => onNav("recurring")}
                style={{
                  ...G,
                  background: "none",
                  color: T.inkMid,
                  border: `1px solid ${T.border}`,
                  borderRadius: 11,
                  padding: "11px 22px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Recorrências
              </button>
            </div>
          </>
        )}
      </Card>
    ) : (
      <Card style={{ padding: isMobile ? 14 : 22 }}>
        {/* issue #87 — CORREÇÃO: revisão adversarial mediu layout real (Chromium
            headless, 360-412px) e mostrou que esta linha (selo de humor +
            saudação + chip da régua) NÃO estourava o card antes deste ajuste —
            ela só se espremia (a pílula da régua quebrava feio em duas linhas).
            O estouro de verdade estava na legenda da composição, mais abaixo
            (ver comentário perto de `compositionSlices.map`). `flexWrap: "wrap"`
            aqui segue valendo por estética — evita a pílula feia — mas não é o
            que fecha a #87. */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, background: mood.badgeBg, color: mood.badgeColor, borderRadius: 9999, padding: "3px 10px", fontSize: 11, fontWeight: 700, border: `1px solid ${mood.insightBorder}`, transition: "all 0.8s" }}>
            <MoodIcon size={10} /> {mood.label}
          </div>
          <span style={{ ...S, fontSize: 13, fontWeight: 600, color: mood.kicker, transition: "color 0.18s" }}>
            {moodGreetingText}
          </span>
          {/* A régua do ritmo, que a tela não mostrava: o percentual do período
              só aparecia no rodapé do card de Ritmo e o de gasto, em lugar
              nenhum. Sem o par não há como reconstruir por que a tela está na
              cor que está.

              Enquanto a base (receita, ou renda declarada no período corrente
              antes de o salário cair — ver periodYardstick) ≥ despesas, este
              par é exatamente o que `calcMood` compara, porque aí
              `envelope === base`. Quando a despesa passa a base os dois
              divergem: o humor satura (envelope vira `exp`, o ratio trava) e o
              chip continua contando a verdade, acima de 100%. */}
          {spentOfIncomePct === null ? null : (
          <span
            data-testid="dashboard-regua-ritmo"
            style={{ ...G, display: "inline-flex", alignItems: "center", gap: 6, background: T.grayLight, borderRadius: 9999, padding: "3px 11px" }}
          >
            <span style={{ ...MONEY, fontSize: 11, fontWeight: 700, color: spentOfIncomePct > 100 ? T.red : T.ink }}>{spentOfIncomePct}%</span>
            <span style={{ fontSize: 11, color: T.inkLight }}>{measuresAgainstDeclared ? "da renda declarada" : "da receita gasta"}</span>
            <span style={{ color: T.border }}>·</span>
            <span style={{ ...MONEY, fontSize: 11, fontWeight: 700, color: T.ink }}>{timePct}%</span>
            <span style={{ fontSize: 11, color: T.inkLight }}>do período</span>
          </span>
          )}
        </div>

        {/* Opção D: o saldo em conta assume o corpo principal e o resultado do
            período fica ao lado, menor. Os dois são corretos, mas respondem a
            perguntas diferentes — e quem abre a Visão Geral está perguntando
            "quanto eu tenho". Medido em produção: R$ 9.992,73 em 3,3rem ao lado
            de R$ 315,57 de saldo real, num KPI de corpo 20.

            O saldo em conta fica em `T.ink`, NÃO na cor do humor: a cor da faixa
            descreve o ritmo do período, e pintar com ela um número que não é do
            período é o que fazia o laranja parecer um veredito sobre o caixa. */}
        <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 16 : 30, flexWrap: "wrap", marginBottom: 18 }}>
          <div data-testid="dashboard-headline-saldo-conta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ ...G, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                {accountHeadline.label ?? "Saldo em conta"}
              </span>
              <InfoTip width={280} text={accountHeadline.tooltip ?? SALDO_EM_CONTA_TOOLTIP} />
            </div>
            <div
              style={{ ...MONEY, fontWeight: 600, fontSize: isMobile ? "2.2rem" : "3.3rem", lineHeight: 1.02, color: accountHeadline.negative ? T.red : T.ink, letterSpacing: "-1px" }}
            >
              {accountHeadline.value}
            </div>
            <AccountBalancesNote as="span" prefix={accountHeadline.notePrefix} accountCount={accountHeadline.accountCount} isMobile={isMobile} organizationId={organizationId} refreshKey={transactionsRefreshToken} inlineContainer={balancesSlot} />
            <GoalReserveBreakdown view={reserve} />
          </div>

          {isMobile ? null : (
            <div style={{ width: 1, alignSelf: "stretch", background: T.border, marginBottom: 4 }} />
          )}

          <div data-testid="dashboard-headline-resultado" style={{ display: "flex", flexDirection: "column", gap: 4, paddingBottom: 4 }}>
            <span style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkMid, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Resultado do período
            </span>
            {/* `fmtAbs` aplica Math.abs, então um resultado negativo renderizava
                idêntico a um positivo. Na `main` o sinal sobrevivia no KPI
                "Saldo do período" (seta vermelha, "resultado negativo") — que
                esta PR removeu ao subir o número para cá. A cor não salva: ela
                é do humor, que mede ritmo, não sinal. */}
            <div
              style={{ ...MONEY, fontWeight: 600, fontSize: isMobile ? "1.6rem" : "2rem", lineHeight: 1.05, color: balance < 0 ? T.red : mood.headlineColor, transition: "color 0.8s", letterSpacing: "-0.5px" }}
            >
              {balance < 0 ? fmtSgn(balance) : fmtAbs(balance)}
            </div>
            <div style={{ ...G, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 12, color: T.inkMid }}>receitas − despesas</span>
              <InfoTip
                width={280}
                text={
                  "Receitas no período: " +
                  fmtAbs(inc) +
                  "\nDespesas no período: " +
                  fmtAbs(exp) +
                  "\nResultado: " +
                  fmtAbs(balance) +
                  (committedToCome > 0
                    ? "\nComprometido a vencer: " + fmtAbs(committedToCome)
                    : "")
                }
              />
            </div>
          </div>
        </div>
        {/* Saldo por conta (desktop) expande AQUI, abaixo da linha inteira: dentro
            da coluna do saldo ele empurraria o "Resultado do período" e o
            divisor para baixo (a linha alinha pelo fim). */}
        <div ref={setBalancesSlot} data-testid="dashboard-balances-slot" />

        <div data-testid="dashboard-composicao">
          <div style={{ ...G, display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: T.inkMid }}>{barIsIncomeSplit ? "Para onde foram as receitas do período" : "Gastos e compromissos do período"}</span>
            <span data-testid="dashboard-composicao-total" style={{ ...MONEY, fontSize: 12, fontWeight: 700, color: T.ink }}>
              {fmtAbs(barTotal)}
            </span>
          </div>
          <div style={{ height: 7, background: T.grayLight, borderRadius: 99, overflow: "hidden", display: "flex" }}>
            <div style={{ width: `${(usedAmt / barTotal) * 100}%`, background: T.inkFaint, transition: "width 0.6s" }} />
            <div style={{ width: `${(committedToCome / barTotal) * 100}%`, background: mood.bar, opacity: 0.4, transition: "width 0.6s, background 0.8s" }} />
            {barIsIncomeSplit ? <div style={{ flex: 1, background: mood.bar, transition: "background 0.18s" }} /> : null}
          </div>
          {/* issue #87 — CAUSA REAL do estouro horizontal: esta legenda (3
              fatias, cada uma com bolinha + rótulo + valor monoespaçado) não
              tinha `flexWrap`. Com valores do dia a dia e o rótulo mais longo
              ("Sobra depois das recorrências"), o `min-content` da linha passa
              de 380px contra ~330-360px disponíveis a 360-390px de viewport.
              Como o card vive numa coluna de grid `1fr` no mobile, o mínimo
              automático da coluna É o `min-content` dos filhos — então o CARD
              INTEIRO trava nessa largura e o scroller (`overflowX: hidden`) do
              shell corta o que sobra, inclusive o valor da última fatia.
              Acontece sempre que há projeção de recorrências (caso normal).
              `flexWrap: "wrap"` + `rowGap` deixa cada fatia cair pra própria
              linha em vez de esticar o card. */}
          <div
            data-testid="dashboard-composicao-legenda"
            style={{ ...G, display: "flex", gap: 14, rowGap: 6, marginTop: 7, flexWrap: "wrap" }}
          >
            {compositionSlices.map(({ label, color, value, opacity }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <div style={{ width: 7, height: 7, borderRadius: 2, background: color, opacity, transition: "background 0.18s", flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: T.inkMid }}>{label}</span>
                <span
                  style={{ ...MONEY, fontSize: 11, color: T.inkMid, fontWeight: 600 }}
                  data-testid={label === "Comprometido a vencer" ? "dashboard-composicao-comprometido" : undefined}
                >
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Card>
    )
  );
}
