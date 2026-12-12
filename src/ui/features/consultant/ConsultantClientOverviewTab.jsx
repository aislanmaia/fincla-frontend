import React from "react";

import { Card, ProgBar } from "../../components/primitives";
import { T } from "../../tokens";
import { G, NUM } from "../../typography";
import { fmtK } from "../../formatters";
import { Donut, Icon, useIsNarrow } from "./consultantUi";
import { fmtMoney0, fmtMoneyIn } from "./consultantFormat";
import { CashFlowChart } from "./ConsultantInsightsCharts.jsx";
import {
  categorySegments,
  diagnosisFactors,
  factorTone,
  overviewGoalsSummary,
  overviewKpis,
  selectClientEvolutionSeries,
} from "./consultantClientOverview";

const TONE = { ink: T.ink, green: T.green, amber: T.amber, red: T.red };
const toneColor = (t) => TONE[t] || T.ink;

// ── KPI ─────────────────────────────────────────────────────────
function RptKpi({ label, value, color = T.ink, sub, hint }) {
  return (
    <Card title={hint} style={{ padding: "14px 16px" }}>
      {/* Piso de 11px (issue #104/#86): Card sem altura fixa nem overflow
          hidden — rótulo e sub sobem sem risco de corte. Mas a 11px uma
          palavra única e longa ("Comprometimento") pode ficar mais larga
          que o card útil na faixa logo acima do breakpoint useIsNarrow(900)
          (grid de 4 colunas com pouca sobra) — sem overflowWrap ela vazava
          pra fora do card em vez de quebrar. `overflowWrap: anywhere`
          resolve na raiz, independente de viewport/fonte: se não couber
          numa linha, quebra dentro da palavra em vez de vazar. */}
      <div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkLight, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7, overflowWrap: "anywhere" }}>{label}</div>
      <div style={{ ...G, ...NUM, fontSize: 20, fontWeight: 800, color, letterSpacing: "-0.01em", lineHeight: 1 }}>{value}</div>
      {/* Mesma geometria do rótulo acima: se o sub quebrar em 2 linhas, o
          grid (align-items:stretch por padrão) estica os 4 cards da linha
          para igualar a altura — só deixa o card mais alto, não vaza; ainda
          assim, overflowWrap evita que a quebra fique feia no meio de uma
          palavra maior que o necessário. */}
      {sub && <div style={{ ...G, fontSize: 11, color: T.inkLight, marginTop: 6, overflowWrap: "anywhere" }}>{sub}</div>}
    </Card>
  );
}

// ── Cabeçalho de card ───────────────────────────────────────────
function CardHead({ title, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
      <div style={{ ...G, fontSize: 14, fontWeight: 800, color: T.ink }}>{title}</div>
      {right}
    </div>
  );
}

// Piso de 11px: chip sem largura/altura fixa e sem lineHeight travado em px
// (padding "2px 6px" absorve o texto maior) — só cresce a pílula, não corta.
const SoonChip = () => (
  <span style={{ ...G, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: T.inkLight, background: T.grayLight, borderRadius: 5, padding: "2px 6px" }}>em breve</span>
);

/** Card "em breve" (Trilha B) — preserva o bloco no layout com um placeholder. */
function StubCard({ title, icon, text, dark }) {
  return (
    <Card style={{ padding: 18, background: dark ? T.darkBg : T.surface, borderColor: dark ? T.darkBg : T.border }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        {icon && <Icon name={icon} size={15} color={dark ? T.darkPurple : T.inkGhost} />}
        <span style={{ ...G, fontSize: 13.5, fontWeight: 800, color: dark ? "#fff" : T.ink }}>{title}</span>
        <span style={{ marginLeft: "auto" }}><SoonChip /></span>
      </div>
      <div style={{ ...G, fontSize: 12, color: dark ? T.darkMuted : T.inkLight, lineHeight: 1.55 }}>{text}</div>
    </Card>
  );
}

// ── Notas do consultor (perfil privado persistido) ──────────────
const GOAL_LABELS = { montar_reserva: "Montar reserva", quitar_dividas: "Quitar dívidas", investir: "Investir", aposentadoria: "Aposentadoria", comprar_imovel: "Comprar imóvel" };
const LEVEL_LABELS = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };
const humanize = (map, v) => (v ? map[v] || (String(v).charAt(0).toUpperCase() + String(v).slice(1)) : null);

function NotesCard({ profile, currency }) {
  const p = profile?.profile;
  const loading = Boolean(profile?.loading) && !profile?.hasLoaded;
  const hasProfile = Boolean(p?.has_profile);
  const goal = humanize(GOAL_LABELS, p?.main_goal);
  const level = humanize(LEVEL_LABELS, p?.experience_level);
  // Só entra na tela quando o backend afirmou um valor. `null` chega tanto de
  // "não cadastrou renda" quanto de "não deu para ler a moeda base do cliente",
  // e nos dois casos o rótulo não deve aparecer: um campo vazio convida a ler
  // ausência como zero. Ver `ConsultantClientProfile.estimated_income`.
  // Sem rótulo (backend anterior à fincla-api#178), a renda está na base do cliente.
  const renda = p?.estimated_income == null
    ? null
    : fmtMoneyIn(p.estimated_income, p.estimated_income_currency ?? currency ?? null);
  return (
    <Card style={{ padding: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Icon name="pencil" size={15} color={T.inkGhost} />
        <span style={{ ...G, fontSize: 13.5, fontWeight: 800, color: T.ink }}>Notas do consultor</span>
        {hasProfile && p?.priority && (
          <span style={{ marginLeft: "auto", ...G, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: T.amber, background: T.amberLight, borderRadius: 99, padding: "2px 8px" }}>prioridade</span>
        )}
      </div>
      {loading ? (
        <div style={{ ...G, fontSize: 12, color: T.inkLight }}>Carregando…</div>
      ) : !hasProfile ? (
        <div style={{ ...G, fontSize: 12, color: T.inkLight, lineHeight: 1.55 }}>Sem notas registradas para este cliente.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {p.notes ? (
            <p style={{ ...G, fontSize: 12.5, color: T.inkMid, lineHeight: 1.6, margin: 0, whiteSpace: "pre-wrap" }}>{p.notes}</p>
          ) : (
            <p style={{ ...G, fontSize: 12, color: T.inkGhost, fontStyle: "italic", margin: 0 }}>Sem anotações escritas.</p>
          )}
          {Array.isArray(p.tags) && p.tags.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {p.tags.map((t) => (
                <span key={t} style={{ ...G, fontSize: 11, fontWeight: 600, color: T.inkMid, background: T.grayLight, borderRadius: 99, padding: "3px 10px" }}>{t}</span>
              ))}
            </div>
          )}
          {(goal || level || renda) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
              {goal && (
                <div><div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkGhost, textTransform: "uppercase", letterSpacing: "0.06em" }}>Objetivo</div><div style={{ ...G, fontSize: 12, fontWeight: 600, color: T.ink, marginTop: 2 }}>{goal}</div></div>
              )}
              {level && (
                <div><div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkGhost, textTransform: "uppercase", letterSpacing: "0.06em" }}>Experiência</div><div style={{ ...G, fontSize: 12, fontWeight: 600, color: T.ink, marginTop: 2 }}>{level}</div></div>
              )}
              {renda && (
                <div><div style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkGhost, textTransform: "uppercase", letterSpacing: "0.06em" }}>Renda estimada</div><div style={{ ...G, ...NUM, fontSize: 12, fontWeight: 600, color: T.ink, marginTop: 2 }}>{renda}</div></div>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ── Donut "para onde vai o dinheiro" ────────────────────────────
// `/analytics/by-category` converte os gastos do cliente para a base DELE (#314).
function SpendingDonutCard({ categories, currency }) {
  const { segments, total } = categorySegments(categories.categories);
  const body = () => {
    if (categories.loading && !categories.hasLoaded) return <div style={{ ...G, fontSize: 12.5, color: T.inkLight, padding: "8px 0" }}>Carregando…</div>;
    if (categories.error && !segments.length) return <div style={{ ...G, fontSize: 12.5, color: T.inkLight, padding: "8px 0" }}>Não foi possível carregar as categorias.</div>;
    if (!segments.length) return <div style={{ ...G, fontSize: 12.5, color: T.inkLight, padding: "8px 0" }}>Sem despesas categorizadas no período.</div>;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
        {/* Centro do donut é `position:absolute; inset:0` sem overflow:hidden
            (ver Donut em consultantUi.jsx) — subir a legenda "no período" não
            corta, só reduz um pouco a folga visual dentro do círculo. */}
        <Donut segments={segments} size={140} stroke={20}
          center={<><span style={{ ...G, ...NUM, fontSize: 18, fontWeight: 800, color: T.ink, lineHeight: 1 }}>{fmtK(total, currency)}</span><span style={{ ...G, fontSize: 11, fontWeight: 700, color: T.inkLight, textTransform: "uppercase" }}>no período</span></>} />
        <div style={{ flex: 1, minWidth: 180, display: "flex", flexDirection: "column", gap: 10 }}>
          {segments.slice(0, 6).map((x) => (
            <div key={x.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: x.color, flexShrink: 0 }} />
              <span style={{ ...G, fontSize: 12.5, color: T.inkMid, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.label}</span>
              <span style={{ ...G, ...NUM, fontSize: 12.5, fontWeight: 700, color: T.ink }}>{fmtMoney0(x.value, currency)}</span>
              {/* width:34 é folga, não corte: "100%" em 11px tabular-nums
                  cabe com sobra (sem overflow:hidden no span). */}
              <span style={{ ...G, ...NUM, fontSize: 11, color: T.inkGhost, width: 34, textAlign: "right" }}>{x.pct}%</span>
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <Card style={{ padding: 18 }}>
      <CardHead title="Para onde vai o dinheiro" right={<span style={{ ...G, fontSize: 11, color: T.inkLight }}>despesas · {fmtMoney0(total, currency)}</span>} />
      {body()}
    </Card>
  );
}

// ── Metas em andamento ──────────────────────────────────────────
function GoalsCard({ goals }) {
  const list = Array.isArray(goals.goals) ? goals.goals : [];
  return (
    <Card style={{ padding: 18 }}>
      <div style={{ ...G, fontSize: 14, fontWeight: 800, color: T.ink, marginBottom: 14 }}>Metas em andamento</div>
      {goals.isLoading && !goals.hasLoaded ? (
        <div style={{ ...G, fontSize: 12.5, color: T.inkLight }}>Carregando…</div>
      ) : list.length === 0 ? (
        <div style={{ ...G, fontSize: 12.5, color: T.inkLight }}>Nenhuma meta cadastrada ainda.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {list.slice(0, 6).map((g) => {
            const pct = Math.max(0, Math.min(100, Math.round(Number(g.progress) || 0)));
            const col = pct >= 60 ? T.green : pct >= 30 ? T.amber : T.red;
            return (
              <div key={g.id ?? g.nome}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, gap: 8 }}>
                  <span style={{ ...G, fontSize: 12.5, fontWeight: 600, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.nome}</span>
                  <span style={{ ...G, ...NUM, fontSize: 12.5, fontWeight: 800, color: col }}>{pct}%</span>
                </div>
                <ProgBar pct={pct} color={col} h={7} />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

// ── Diagnóstico de saúde ────────────────────────────────────────
function DiagnosisCard({ health }) {
  const factors = diagnosisFactors(health.data);
  return (
    <Card style={{ padding: 18 }}>
      <div style={{ ...G, fontSize: 14, fontWeight: 800, color: T.ink, marginBottom: 14 }}>Diagnóstico de saúde</div>
      {health.loading && !health.data ? (
        <div style={{ ...G, fontSize: 12.5, color: T.inkLight }}>Carregando…</div>
      ) : factors.length === 0 ? (
        <div style={{ ...G, fontSize: 12.5, color: T.inkLight }}>Sem dados suficientes.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
          {factors.map((f) => {
            // `v: null` = fator sem base de cálculo (ex.: reserva quando não houve
            // despesa no período). Colorir e desenhar barra zerada faria o fator
            // parecer o PIOR possível, quando o certo é dizer que não dá para medir.
            const indefinido = f.v === null || f.v === undefined;
            const col = indefinido ? T.inkGhost : toneColor(factorTone(f.v));
            return (
              <div key={f.key}>
                {/* Rótulo + hint precisam caber numa linha só: se os dois
                    quebrarem, o par sai de rente com a ProgBar logo abaixo
                    e esse fator fica mais alto que os irmãos na coluna
                    (achado da revisão da PR #107, ex.: "Comprometimento de
                    renda" + "renda muito comprometida" em fontes largas).
                    Mesmo padrão já usado no donut acima (rótulo trunca com
                    reticências, o valor à direita nunca encolhe) — o hint é
                    a peça com o sinal de cor (verde/âmbar/vermelho), então é
                    ele que fica inteiro; o rótulo cede primeiro. */}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, gap: 8 }}>
                  <span style={{ ...G, fontSize: 12, fontWeight: 600, color: T.ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.label}</span>
                  <span style={{ ...G, fontSize: 11, color: col, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>{f.hint}</span>
                </div>
                {indefinido ? (
                  // Trilho liso é pixel-idêntico a uma barra em 0% — o fator
                  // continuaria se lendo como o pior valor possível, que é o
                  // contrário do que "não dá para medir" quer dizer. O tracejado
                  // marca ausência de medida sem sugerir grandeza nenhuma.
                  <div
                    data-testid="fator-indefinido"
                    style={{ height: 6, borderRadius: 999, border: `1px dashed ${T.border}`, background: "transparent" }}
                  />
                ) : (
                  <ProgBar pct={f.v} color={col} h={6} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/**
 * Aba "Visão geral" do relatório do cliente (RF.1b), fiel a `cons-relatorio.jsx`:
 * card de leitura da IA (stub), 4 KPIs, e um corpo de 2 colunas (mobile-first,
 * empilha em telas estreitas) — donut "para onde vai o dinheiro", evolução (stub),
 * metas, ritmo (stub) à esquerda; diagnóstico, alertas/notas/próximos-passos
 * (stubs) à direita. Recebe o estado dos hooks por-org via props.
 */
export function ConsultantClientOverviewTab({ client, health, categories, goals, evolution, profile }) {
  const narrow = useIsNarrow(900);
  const kpis = overviewKpis({ client, health: health.data });
  const healthReady = health.hasLoaded && !!health.data;
  const goalsSummary = overviewGoalsSummary(health.data);
  const evolutionSeries = selectClientEvolutionSeries(evolution?.months);
  // A moeda base do cliente, rotulada pela carteira (#314). `null` = não sabemos →
  // os valores saem "—", nunca "R$".
  const currency = client?.currency ?? null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Leitura da IA — Trilha B */}
      <Card style={{ padding: 18, background: `linear-gradient(160deg, ${T.purpleLight}, ${T.surface} 70%)`, borderColor: "#E6DEFB" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 11 }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: T.purple, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="sparkles" size={14} color="#fff" /></div>
          <span style={{ ...G, fontSize: 13, fontWeight: 800, color: T.ink }}>Leitura da IA sobre {String(client.client_name || "").split(" ")[0]}</span>
          <span style={{ marginLeft: "auto" }}><SoonChip /></span>
        </div>
        <p style={{ ...G, fontSize: 12.5, color: T.inkMid, lineHeight: 1.65, margin: 0 }}>
          Em breve a IA vai ler os números deste cliente e sugerir um resumo executivo, um plano de ação e mensagens prontas para você revisar e enviar.
        </p>
      </Card>

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0,1fr) minmax(0,1fr)" : "repeat(4, minmax(0,1fr))", gap: 12 }}>
        {kpis.map((k) => (
          <RptKpi key={k.key} label={k.label} value={healthReady || k.key === "balance" ? k.value : "…"} color={toneColor(k.tone)} sub={k.sub} hint={k.hint} />
        ))}
      </div>

      {/* Corpo 2 colunas (minmax(0,…) deixa a coluna 1fr encolher — sem overflow) */}
      <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0,1fr)" : "minmax(0,1fr) 340px", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <SpendingDonutCard categories={categories} currency={currency} />
          <CashFlowChart
            data={evolutionSeries}
            loading={Boolean(evolution?.loading) && !evolution?.hasLoaded}
            title="Evolução mensal"
            subtitle="Receita × despesa e saldo, mês a mês"
            emptyText="Sem histórico mensal para este cliente."
            currency={currency}
          />
          <SpendingPaceStub />
          <GoalsCard goals={goals} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <DiagnosisCard health={health} />
          <Card style={{ padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ ...G, fontSize: 14, fontWeight: 800, color: T.ink }}>Metas no prazo</div>
              <Icon name="target" size={14} color={T.inkGhost} />
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ ...G, ...NUM, fontSize: 22, fontWeight: 800, color: T.ink }}>{goalsSummary.onTrack} de {goalsSummary.total}</span>
            </div>
            <div style={{ ...G, ...NUM, fontSize: 12, color: T.inkLight, marginTop: 3 }}>progresso médio {goalsSummary.progress}%</div>
          </Card>
          <StubCard title="Alertas ativos" icon="alert" text="Em breve: alertas automáticos de risco (dívida, orçamento estourado, atividade parada)." />
          <NotesCard profile={profile} currency={currency} />
          <StubCard title="Próximos passos sugeridos" icon="flag" text="Em breve: um plano de ação priorizado, detalhável com IA." dark />
        </div>
      </div>
    </div>
  );
}

function SpendingPaceStub() {
  return <StubCard title="Ritmo de gastos" icon="bar" text="Em breve: acumulado real vs. orçamento do mês, com projeção de fechamento." />;
}
