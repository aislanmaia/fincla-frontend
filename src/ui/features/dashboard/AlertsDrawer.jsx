import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { SideDrawer } from "../../components/SideDrawer.jsx";
import { T } from "../../tokens";
import { AdjustBudgetDialog } from "./AdjustBudgetDialog.jsx";
import { useCategoryBudgetsState } from "./useCategoryBudgets.js";
import { G, MONEY } from "../../typography";
import { BALANCE_TONES } from "./overviewTones.js";
import {
  LEVEL_CHIP,
  alertHeadline,
  baselineText,
  listGroups,
  monthName,
  moneyRound,
  moneyText,
  shortDate,
  transactionsNavOpts,
} from "./overviewAlertsView.js";

const LEVEL_TONE = { urgent: "red", attention: "amber", on_track: "green" };

export function LevelChip({ level, wide = false }) {
  const colors = BALANCE_TONES[LEVEL_TONE[level]];
  return (
    <span
      style={{ ...G, display: "inline-flex", justifyContent: "center", flex: "none", minWidth: wide ? "100%" : 66, boxSizing: "border-box", padding: "3px 8px", borderRadius: 999, background: colors.chipBg, color: colors.chipFg, fontSize: 11, fontWeight: 700 }}
    >
      {LEVEL_CHIP[level]}
    </span>
  );
}

export function Headline({ alert, parts = null, fontSize = 14 }) {
  return (
    <span style={{ ...G, fontSize, color: T.ink }}>
      {(parts ?? alertHeadline(alert)).map((part, i) => (part.bold ? <b key={i}>{part.text}</b> : <React.Fragment key={i}>{part.text}</React.Fragment>))}
    </span>
  );
}

const GROUP_HEADING = { ...G, margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight };

/**
 * Lista por nível (final-avisos): Urgente, Atenção e Em dia (sempre). Só a linha de um aviso com
 * detalhe é tocável; as outras (o ritmo e o positivo do card) são só leitura. Sem botões dentro das linhas.
 */
function AlertsList({ groups, onOpen, showHint }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {showHint ? <div style={{ ...G, fontSize: 13, color: T.inkLight }}>Toque num aviso para ver o detalhe</div> : null}
      {groups.map((group) => (
        <section key={group.level} aria-label={group.heading} data-testid={`alerts-group-${group.level}`} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <h3 style={GROUP_HEADING}>
            {group.heading} · {group.items.length}
          </h3>
          {group.items.length === 0 ? (
            <div data-testid="alerts-group-empty" style={{ ...G, fontSize: 14, color: T.inkLight }}>Nenhum ponto em dia por enquanto</div>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {group.items.map((item) => {
                const openable = item.alertId !== null;
                return (
                  <li key={item.key} style={{ borderTop: `1px solid ${T.grayLight}` }}>
                    <div
                      data-testid="alerts-row"
                      {...(openable
                        ? {
                            role: "button",
                            tabIndex: 0,
                            className: "fincla-press",
                            onClick: () => onOpen(item.alertId),
                            onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(item.alertId); } },
                          }
                        : {})}
                      style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, boxSizing: "border-box", ...(openable ? { cursor: "pointer", margin: "0 -8px", padding: "0 8px" } : {}) }}
                    >
                      <LevelChip level={item.level} />
                      <span style={{ flex: 1, minWidth: 0 }}><Headline alert={item.alert} parts={item.parts ?? null} /></span>
                      {openable ? <ChevronRight size={16} color={T.inkGhost} aria-hidden /> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

const FIGURE_LABEL = { ...G, fontSize: 12, color: T.inkLight };
const FIGURE_VALUE = { ...MONEY, fontSize: 20, fontWeight: 700, color: T.ink };

function Figure({ label, value, color, testId }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
      <span style={FIGURE_LABEL}>{label}</span>
      <span data-testid={testId} style={{ ...FIGURE_VALUE, color: color ?? T.ink }}>{value}</span>
    </div>
  );
}

function LargestTransactions({ items }) {
  if (!items?.length) return null;
  return (
    <section aria-label="Maiores lançamentos">
      <h3 style={{ ...G, margin: "0 0 4px", fontSize: 13, fontWeight: 700, color: T.ink }}>Maiores lançamentos</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {items.map((tx) => (
          <li key={tx.id} data-testid="alert-largest-tx" style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: `1px solid ${T.grayLight}`, ...G, fontSize: 14, color: T.ink }}>
            <span>{tx.description} · {shortDate(tx.date)}</span>
            <span style={{ ...MONEY }}>{moneyText(tx.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BudgetBody({ alert }) {
  const b = alert.budget;
  if (!b) return null;
  const exceeded = alert.type === "budget_exceeded";
  const tone = BALANCE_TONES[LEVEL_TONE[alert.level]];
  const pct = Math.max(0, Math.min(100, b.usage_percent));
  const days = `faltam ${b.days_remaining} ${b.days_remaining === 1 ? "dia" : "dias"}`;
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        <Figure label="Gasto" value={moneyRound(b.spent)} testId="alert-spent" />
        <Figure label="Orçamento" value={moneyRound(b.limit)} testId="alert-limit" />
        {exceeded
          ? <Figure label="Passou" value={moneyRound(b.over_by)} color={T.red} testId="alert-over" />
          : <Figure label="Ainda cabe" value={moneyRound(b.remaining)} color={T.green} testId="alert-remaining" />}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ height: 10, borderRadius: 999, background: T.grayLight }}>
          <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: tone.dot }} />
        </div>
        <div data-testid="alert-days" style={{ ...G, fontSize: 12, color: T.inkGhost }}>
          {b.per_day ? `${days} · cerca de ${moneyRound(b.per_day)} por dia` : days}
        </div>
      </div>
      <BudgetTrendLine trend={alert.trend} />
    </>
  );
}

/** Orçamento + tendência no mesmo aviso: o segundo fato vira uma linha no detalhe. */
function BudgetTrendLine({ trend }) {
  if (!trend) return null;
  const base = baselineText(trend.baseline_months);
  const pct = Number.isFinite(trend.increase_percent) ? `+${Math.round(trend.increase_percent)}%` : "—";
  return (
    <div data-testid="alert-trend" style={{ ...G, fontSize: 13, color: T.inkMid }}>
      Acima da sua média: {moneyRound(trend.spent)} contra média de {moneyRound(trend.average)}
      {base ? ` (${base})` : ""}, {pct}
    </div>
  );
}

function TrendBody({ alert }) {
  const t = alert.trend;
  if (!t) return null;
  const base = baselineText(t.baseline_months);
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        <Figure label="Gasto no mês" value={moneyRound(t.spent)} testId="alert-spent" />
        <Figure label={base ? `Média de ${base}` : "Média"} value={moneyRound(t.average)} testId="alert-average" />
      </div>
    </>
  );
}

function IncomeBody({ alert }) {
  const i = alert.income;
  if (!i) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
      <Figure label="Renda mensal" value={moneyRound(i.declared_monthly_income)} testId="alert-income" />
      <Figure label="Gasto no mês" value={moneyRound(i.spent)} testId="alert-spent" />
      <Figure label="Passou" value={moneyRound(i.over_by)} color={T.red} testId="alert-over" />
    </div>
  );
}

function ResultBody({ alert }) {
  const r = alert.result;
  if (!r) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
      <Figure label="Entrou" value={moneyRound(r.income)} testId="alert-entrou" />
      <Figure label="Saiu" value={moneyRound(r.expenses)} testId="alert-saiu" />
      <Figure label="Resultado" value={moneyRound(r.result)} color={T.green} testId="alert-resultado" />
    </div>
  );
}

/** "Em dia": cada categoria com o gasto do mês e a média; tocar numa abre os lançamentos dela. */
function OnTrackBody({ alert, isMobile, onOpenCategory }) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {alert.on_track_categories?.map((row) => (
        <li key={row.category.tag_id} style={{ borderTop: `1px solid ${T.grayLight}` }}>
          <button
            type="button"
            data-testid="alert-ontrack-category"
            onClick={() => onOpenCategory(row.category.tag_id)}
            style={{ ...G, display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 0", minHeight: isMobile ? 44 : undefined, border: "none", background: "none", cursor: "pointer", fontSize: 14, color: T.ink, textAlign: "left" }}
          >
            <span>{row.category.name}</span>
            <span>
              <b style={{ ...MONEY }}>{moneyRound(row.spent)}</b>
              <span style={{ color: T.inkGhost }}> · média {moneyRound(row.average)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Ações do detalhe de um aviso: um ARRAY, para entrarem mais botões sem mudar o desenho
 * ("Ajustar orçamento" #377, "Ignorar este mês" #379, "Avisar se passar de R$ X por dia" #380).
 * Cada item: `{ key, label, variant: "primary" | "secondary", onRun }`; a ordem do array é a da tela.
 */
export function alertActions(alert, { onOpenTransactions, onAdjustBudget = null, onRegisterIncome = null }) {
  const actions = [];
  if (onRegisterIncome && alert.type === "no_income") {
    actions.push({ key: "register-income", label: "Registrar receita", variant: "primary", onRun: onRegisterIncome });
  }
  // Só com o orçamento da categoria em mãos: o botão não aparece se não puder salvar de ponta a ponta.
  if (onAdjustBudget && alert.budget && ["budget_exceeded", "budget_near_limit"].includes(alert.type) && alert.category) {
    actions.push({ key: "adjust-budget", label: "Ajustar orçamento", variant: "primary", onRun: onAdjustBudget });
  }
  const hasCategory = Boolean(alert.category) && ["budget_exceeded", "budget_near_limit", "category_above_average"].includes(alert.type);
  if (hasCategory) {
    actions.push({
      key: "transactions",
      label: `Ver lançamentos de ${alert.category.name}`,
      variant: "secondary",
      onRun: () => onOpenTransactions(alert.category.tag_id),
    });
  }
  return actions;
}

function AlertActions({ actions }) {
  if (actions.length === 0) return null;
  return (
    <div data-testid="alert-actions" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto", paddingTop: 8 }}>
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={a.onRun}
          style={{ ...G, minHeight: 44, borderRadius: 10, padding: "0 14px", fontSize: 14, fontWeight: 600, cursor: "pointer", border: a.variant === "primary" ? "none" : `1px solid ${T.border}`, background: a.variant === "primary" ? T.ink : T.surface, color: a.variant === "primary" ? "#fff" : T.ink }}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

function AlertDetail({ alert, month, isMobile, actionsReady, onAdjustBudget, onRegisterIncome, onBack, onOpenTransactions }) {
  const actions = alertActions(alert, { onOpenTransactions, onAdjustBudget, onRegisterIncome });
  let body = null;
  let subtitle = null;
  if (alert.type === "budget_exceeded" || alert.type === "budget_near_limit") body = <BudgetBody alert={alert} />;
  else if (alert.type === "category_above_average") body = <TrendBody alert={alert} />;
  else if (alert.type === "spending_above_income") body = <IncomeBody alert={alert} />;
  else if (alert.type === "result_on_track") body = <ResultBody alert={alert} />;
  else if (alert.type === "categories_on_track") {
    const base = baselineText(alert.on_track_baseline_months);
    subtitle = `Gasto de ${month} até hoje${base ? ` · média de ${base}` : ""}`;
    body = <OnTrackBody alert={alert} isMobile={isMobile} onOpenCategory={onOpenTransactions} />;
  }
  return (
    <div data-testid="alert-detail" style={{ display: "flex", flexDirection: "column", gap: 18, flex: "1 0 auto" }}>
      <button
        type="button"
        onClick={onBack}
        style={{ ...G, alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 4, minHeight: isMobile ? 44 : undefined, padding: 0, border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, color: T.inkMid }}
      >
        <ChevronLeft size={16} strokeWidth={2.2} aria-hidden /> Avisos
      </button>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <LevelChip level={alert.level} wide />
        <h3 style={{ ...G, margin: 0, fontSize: 20, fontWeight: 700, color: T.ink }}>
          <Headline alert={alert} fontSize={20} />
        </h3>
        {subtitle ? <span style={{ ...G, fontSize: 13, color: T.inkLight }}>{subtitle}</span> : null}
      </div>
      {body}
      <LargestTransactions items={alert.largest_transactions} />
      {/* As ações ficam ancoradas embaixo (margin-top: auto): quando entram, depois da leitura dos
          orçamentos, nada do que já está na tela se desloca. */}
      {actionsReady ? <AlertActions actions={actions} /> : null}
    </div>
  );
}

/**
 * Gaveta A: lista por nível → detalhe na MESMA gaveta. No computador é o painel lateral (cartão da
 * prancha); no celular, a folha que sobe de baixo (`BottomSheet`). Esc fecha, o foco fica preso dentro
 * e volta ao card ao fechar (as duas primitivas já cuidam disso).
 *
 * `alertId` = aviso aberto no detalhe (`null` = a lista). `rhythm` = a linha do ritmo do card (entra no
 * nível dela, sem detalhe). `onNewTx` abre o lançamento (a ação "Registrar receita" do aviso de falta de receita).
 */
export function AlertsDrawer({ response, organizationId = null, alertId, isMobile, rhythm = null, onSelect, onClose, onNav, onNewTx = null }) {
  const alerts = response.alerts;
  const selected = alertId ? alerts.find((a) => a.id === alertId) ?? null : null;
  const month = monthName(response.as_of_date);
  const title = `Avisos de ${month}`;
  const openTransactions = (tagId) => {
    onNav("transactions", transactionsNavOpts(response, tagId));
    onClose();
  };
  const registerIncome = () => {
    onClose();
    onNewTx({ tipo: "receita" });
  };
  const [adjusting, setAdjusting] = useState(false);
  useEffect(() => { setAdjusting(false); }, [selected?.id]);
  // O botão "Ajustar orçamento" só existe com o orçamento da categoria em mãos (ele grava de ponta a
  // ponta); as ações esperam essa leitura terminar para entrarem todas de uma vez, na ordem da prancha.
  const isBudgetAlert = Boolean(selected) && (selected.type === "budget_exceeded" || selected.type === "budget_near_limit") && Boolean(selected.category);
  const { limits, loaded } = useCategoryBudgetsState({ organizationId, enabled: Boolean(organizationId) && isBudgetAlert, today: String(response.as_of_date ?? "").slice(0, 10) || undefined });
  const budgetRef = isBudgetAlert ? limits.get(String(selected.category.tag_id)) ?? null : null;
  const canAdjust = Boolean(budgetRef?.id);
  const actionsReady = !isBudgetAlert || !organizationId || loaded;
  const viewKey = selected?.id ?? "list";
  // Direção da troca lista ↔ detalhe (P3): decidida NA troca e guardada, para um re-render no meio do
  // deslize (a leitura dos orçamentos chegando) não cortar a animação. No primeiro render não há direção:
  // a gaveta entrando já carrega o conteúdo.
  const nav = useRef({ key: viewKey, dir: null });
  if (nav.current.key !== viewKey) nav.current = { key: viewKey, dir: viewKey === "list" ? "back" : "fwd" };
  const content = selected
    ? <AlertDetail alert={selected} month={month} isMobile={isMobile} actionsReady={actionsReady} onAdjustBudget={canAdjust ? () => setAdjusting(true) : null} onRegisterIncome={onNewTx ? registerIncome : null} onBack={() => onSelect(null)} onOpenTransactions={openTransactions} />
    : <AlertsList groups={listGroups(response, { rhythm })} onOpen={onSelect} showHint={isMobile} />;
  const wrapped = (
    <div key={viewKey} className="fincla-view" data-testid="alerts-view" data-dir={nav.current.dir ?? undefined} style={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
      {content}
    </div>
  );
  const dialog = adjusting && canAdjust ? (
    <AdjustBudgetDialog
      alert={selected}
      budget={budgetRef}
      organizationId={organizationId}
      asOfDate={response.as_of_date}
      isMobile={isMobile}
      onClose={() => setAdjusting(false)}
    />
  ) : null;
  if (isMobile) {
    // Com a folha de ajuste aberta, a de avisos não fecha nem prende o foco (a de cima é quem responde).
    return (
      <>
        <BottomSheet title={title} testIdPrefix="alerts-sheet" trapFocus={!dialog} dismissible={!dialog} contentKey={viewKey} onClose={onClose}>
          {wrapped}
        </BottomSheet>
        {dialog}
      </>
    );
  }
  return (
    <>
      <SideDrawer title={title} subtitle={selected ? null : "Toque num aviso para ver o detalhe"} hideHeader={Boolean(selected)} appearance="card" width={460} testId="alerts-drawer" view={viewKey} onClose={onClose}>
        {wrapped}
      </SideDrawer>
      {dialog}
    </>
  );
}
