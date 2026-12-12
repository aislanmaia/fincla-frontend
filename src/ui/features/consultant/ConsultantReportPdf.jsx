import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { debtsAndCardsKpi, fmtMoney0, loansClientRow } from "./consultantFormat";
import { fmtTotals } from "./consultantCurrency.js";

/**
 * Documento PDF do consolidado da carteira (relatório apresentável ao cliente).
 * Módulo **pesado** (`@react-pdf/renderer`) — importado dinamicamente só no
 * momento do export, para não entrar no bundle inicial. Recebe o `data` já
 * agregado pela `ConsultantInsightsPage` (KPIs + séries + consolidado do período)
 * — nenhum endpoint novo.
 */

const C = {
  ink: "#0F0F0D",
  mid: "#4B5563",
  // #9CA3AF dava ~2.5:1 sobre a página branca — reprova WCAG 1.4.3 (4.5:1).
  // #6B7280 é o mesmo ajuste de contraste feito em T.inkGhost (tokens.js):
  // 4.83:1 sobre branco, calculado pela fórmula de luminância relativa.
  // Só a COR mudou aqui — os fontSize abaixo voltaram ao valor original:
  // isto é StyleSheet do @react-pdf/renderer (pt de PDF, layout A4 fixo,
  // <Section wrap={false}>), não px de tela — o piso de 11px da issue #86
  // não se aplica 1:1 e chegou a quebrar linha nos 4 KPIs.
  light: "#6B7280",
  border: "#E5E7EB",
  bg: "#F9FAFB",
  green: "#059669",
  red: "#DC2626",
  purple: "#7C3AED",
};

const st = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: 40, fontSize: 10, color: C.ink, fontFamily: "Helvetica" },
  brand: { fontSize: 9, fontFamily: "Helvetica-Bold", color: C.purple, letterSpacing: 1, textTransform: "uppercase" },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold", marginTop: 4 },
  sub: { fontSize: 10, color: C.mid, marginTop: 3 },
  headerRule: { borderBottomWidth: 1, borderBottomColor: C.border, marginTop: 12, marginBottom: 16 },
  kpiRow: { flexDirection: "row", gap: 10, marginBottom: 18 },
  kpi: { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 6, padding: 10 },
  kpiLabel: { fontSize: 7.5, color: C.light, textTransform: "uppercase", letterSpacing: 0.5 },
  kpiSub: { fontSize: 7.5, color: C.light, marginTop: 3 },
  kpiValue: { fontSize: 14, fontFamily: "Helvetica-Bold", marginTop: 5 },
  sectionTitle: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 8 },
  row: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: C.border },
  th: { fontSize: 8, color: C.light, textTransform: "uppercase", letterSpacing: 0.5, fontFamily: "Helvetica-Bold" },
  cell: { fontSize: 9.5 },
  empty: { fontSize: 9.5, color: C.light, paddingVertical: 6 },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 8, color: C.light, textAlign: "center", borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8 },
});

function Kpi({ label, value, color, sub }) {
  return (
    <View style={st.kpi}>
      <Text style={st.kpiLabel}>{label}</Text>
      <Text style={[st.kpiValue, color ? { color } : {}]}>{value}</Text>
      {sub ? <Text style={st.kpiSub}>{sub}</Text> : null}
    </View>
  );
}

function Row({ cells, widths, header }) {
  return (
    <View style={st.row}>
      {cells.map((c, i) => (
        <Text key={i} style={[header ? st.th : st.cell, { width: widths[i], textAlign: i === 0 ? "left" : "right" }, c.color ? { color: c.color } : {}]}>
          {c.text}
        </Text>
      ))}
    </View>
  );
}

function Section({ title, children, wrap = false }) {
  return (
    <View wrap={wrap}>
      <Text style={st.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const cell = (text, color) => ({ text, color });

export function ConsultantReportDoc({ data }) {
  const {
    consultantName = "",
    generatedAt = "",
    summary = {},
    // `null` quando não deu para consolidar (fincla-api#144). Um default de 0 num
    // PDF é pior que na tela: o relatório é levado para a reunião e não tem como
    // ser conferido depois.
    // Por moeda (`totalPatrimonio`); carteira mista sai como a quebra (#314).
    patrimonio = null,
    readingCurrency = null,
    health = null,
    risk = 0,
    totalClients = 0,
    cardDebt = null,
    // A moeda em que escrever cada agregado (`aggregateCurrency`): a de leitura quando
    // o backend converteu (fincla-api#505); numa API anterior, só o rótulo confiável.
    // `null` → "—", nunca um símbolo sobre moedas misturadas.
    cardDebtCurrency = null,
    // Estado de `useConsultantTotalCardDebt` (cartões + dívidas); sem ele, só `cardDebt`.
    debts = null,
    cashFlow = [],
    cashFlowCurrency = null,
    expenses = [],
    expensesCurrency = null,
    goals = [],
    commitment = [],
  } = data || {};

  const debtsKpi = debtsAndCardsKpi(debts ?? { totalDebt: cardDebt }, cardDebtCurrency, fmtMoney0);
  // Primeira linha da seção: a quebra do KPI (dívidas · cartões · total), com o "≥" do KPI quando incompleto.
  const loansText = fmtMoney0(debts?.totalLoansDebt, cardDebtCurrency);
  const debtsLine = debts?.hasLoansFields
    ? `Dívidas ${debts?.loansComplete === false && loansText !== "—" ? `≥ ${loansText}` : loansText} · Cartões ${fmtMoney0(debts.totalDebt, cardDebtCurrency)} · Total ${debtsKpi.value}`
    : `Cartões ${fmtMoney0(debts?.totalDebt ?? cardDebt, cardDebtCurrency)}`;
  // `undefined` = API anterior (sem tabela); `null` = leitura falhou (aviso, nunca "sem dívidas"); array = lido.
  const loansByClient = debts?.loansByClient;
  const lastCommitment = commitment.length ? commitment[commitment.length - 1] : null;
  // `/reports/consolidated` CONVERTE para a moeda de leitura e diz qual é; um total
  // sem cotação vem `null` e sai "—", não "R$ 0" (#314).
  const summaryCurrency = summary?.currency ?? null;

  return (
    <Document title="Fincla — Consolidado da carteira" author="Fincla">
      <Page size="A4" style={st.page}>
        <View>
          <Text style={st.brand}>Fincla · Consultor</Text>
          <Text style={st.title}>Consolidado da carteira</Text>
          <Text style={st.sub}>
            {consultantName ? `${consultantName} · ` : ""}Gerado em {generatedAt}
          </Text>
        </View>
        <View style={st.headerRule} />

        <View style={st.kpiRow}>
          <Kpi label="Patrimônio" value={fmtTotals(patrimonio, fmtMoney0, readingCurrency)} />
          <Kpi label="Saúde média" value={health != null ? `${Math.round(health)}/100` : "—"} color={C.green} />
          <Kpi label="Clientes em risco" value={`${risk} de ${totalClients}`} color={C.red} />
          <Kpi label={debtsKpi.label} value={debtsKpi.value} sub={[debtsKpi.sub, debtsKpi.hint].filter(Boolean).join("\n")} color={C.red} />
        </View>

        <Section title="Consolidado do período">
          <Row header widths={["70%", "30%"]} cells={[cell("Métrica"), cell("Valor")]} />
          <Row widths={["70%", "30%"]} cells={[cell("Receita total"), cell(fmtMoney0(summary.total_income, summaryCurrency), C.green)]} />
          <Row widths={["70%", "30%"]} cells={[cell("Despesa total"), cell(fmtMoney0(summary.total_expenses, summaryCurrency), C.red)]} />
          <Row widths={["70%", "30%"]} cells={[cell("Saldo"), cell(fmtMoney0(summary.balance, summaryCurrency))]} />
          <Row widths={["70%", "30%"]} cells={[cell("Transações"), cell(String(summary.total_transactions ?? 0))]} />
          <Row widths={["70%", "30%"]} cells={[cell("Organizações (clientes)"), cell(String(summary.organizations_count ?? 0))]} />
        </Section>

        <Section title="Fluxo mês a mês">
          <Row header widths={["28%", "24%", "24%", "24%"]} cells={[cell("Mês"), cell("Receita"), cell("Despesa"), cell("Saldo")]} />
          {cashFlow.length ? (
            cashFlow.map((m, i) => (
              <Row key={i} widths={["28%", "24%", "24%", "24%"]} cells={[
                cell(m.month),
                cell(fmtMoney0(m.income, cashFlowCurrency), C.green),
                cell(fmtMoney0(m.expenses, cashFlowCurrency), C.red),
                cell(fmtMoney0(m.balance, cashFlowCurrency)),
              ]} />
            ))
          ) : (
            <Text style={st.empty}>Sem fluxo agregado no período.</Text>
          )}
        </Section>

        <Section title="Onde a base gasta">
          {expenses.length ? (
            expenses.map((e, i) => (
              <Row key={i} widths={["70%", "30%"]} cells={[cell(e.label), cell(fmtMoney0(e.value, expensesCurrency))]} />
            ))
          ) : (
            <Text style={st.empty}>Sem gastos agregados no período.</Text>
          )}
        </Section>

        <Section title="Progresso de metas por tipo">
          {goals.length ? (
            goals.map((g, i) => (
              <Row key={i} widths={["70%", "30%"]} cells={[cell(g.label), cell(`${g.value}%`)]} />
            ))
          ) : (
            <Text style={st.empty}>Nenhuma meta ativa na base.</Text>
          )}
        </Section>

        {lastCommitment && (
          <Section title="Comprometimento de renda">
            <Row widths={["70%", "30%"]} cells={[cell(`Último mês (${lastCommitment.month})`), cell(`${lastCommitment.pct}% da renda`, C.purple)]} />
          </Section>
        )}

        <Section title="Dívidas" wrap>
          <Text style={st.sub}>{debtsLine}</Text>
          {loansByClient === null ? (
            <Text style={st.empty}>Não foi possível ler as dívidas dos clientes.</Text>
          ) : Array.isArray(loansByClient) ? (
            loansByClient.length ? (
              <View>
                <Row header widths={["44%", "28%", "28%"]} cells={[cell("Cliente"), cell("Quanto deve"), cell("Situação")]} />
                {loansByClient.map((item, i) => {
                  const r = loansClientRow(item, cardDebtCurrency, fmtMoney0);
                  return <Row key={i} widths={["44%", "28%", "28%"]} cells={[cell(r.name), cell(r.owed), cell(r.status, r.late ? C.red : undefined)]} />;
                })}
              </View>
            ) : (
              <Text style={st.empty}>Nenhuma dívida ativa na carteira.</Text>
            )
          ) : null}
        </Section>

        <Text style={st.footer} fixed>Fincla · Relatório consolidado da carteira · {generatedAt}</Text>
      </Page>
    </Document>
  );
}
