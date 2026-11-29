import React, { useEffect, useState } from "react";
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
  groupByLevel,
  isAllClear,
  monthName,
  positiveText,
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
      style={{ ...G, display: "inline-flex", justifyContent: "center", minWidth: wide ? "100%" : 58, boxSizing: "border-box", padding: "3px 10px", borderRadius: 999, background: colors.chipBg, color: colors.chipFg, fontSize: 11, fontWeight: 700 }}
    >
      {LEVEL_CHIP[level]}
    </span>
  );
}

export function Headline({ alert, parts = null }) {
  return (
    <span style={{ ...G, fontSize: 14, color: T.ink }}>
      {(parts ?? alertHeadline(alert)).map((part, i) => (part.bold ? <b key={i}>{part.text}</b> : <React.Fragment key={i}>{part.text}</React.Fragment>))}
    </span>
  );
}

/** Lista por nível: linhas sem botões (a linha inteira é o toque que abre o detalhe). */
function AlertsList({ alerts, onOpen, positive, showHint = true }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {showHint ? <div style={{ ...G, fontSize: 13, color: T.inkLight }}>Toque num aviso para ver o detalhe</div> : null}
      {positive ? (
        <section aria-label="Em dia" data-testid="alerts-group-on_track">
          <h3 style={{ ...G, margin: "0 0 4px", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight }}>Em dia</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderTop: `1px solid ${T.grayLight}` }}>
            <LevelChip level="on_track" />
            <span style={{ ...G, fontSize: 14, color: T.ink }}>{positive}</span>
          </div>
        </section>
      ) : null}
      {groupByLevel(alerts).map((group) => (
        <section key={group.level} aria-label={group.heading} data-testid={`alerts-group-${group.level}`}>
          <h3 style={{ ...G, margin: "0 0 4px", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight }}>
            {group.heading} · {group.items.length}
          </h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {group.items.map((alert) => (
              <li key={alert.id} style={{ borderTop: `1px solid ${T.grayLight}` }}>
                <div
                  role="button"
                  tabIndex={0}
                  data-testid="alerts-row"
                  onClick={() => onOpen(alert.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(alert.id); } }}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", cursor: "pointer", minHeight: 44 }}
                >
                  <LevelChip level={alert.level} />
                  <span style={{ flex: 1, minWidth: 0 }}><Headline alert={alert} /></span>
                  <ChevronRight size={16} color={T.inkLight} aria-hidden />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const FIGURE_LABEL = { ...G, fontSize: 12, color: T.inkLight };
const FIGURE_VALUE = { ...MONEY, fontSize: 20, fontWeight: 700, color: T.ink };

function Figure({ label, value, color, testId }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <span style={FIGURE_LABEL}>{label}</span>
      <span data-testid={testId} style={{ ...FIGURE_VALUE, color: color ?? T.ink }}>{value}</span>
    </div>
  );
}

function LargestTransactions({ items }) {
  if (!items?.length) return null;
  return (
    <section aria-label="Maiores lançamentos">
      <h3 style={{ ...G, margin: "0 0 6px", fontSize: 13, fontWeight: 700, color: T.ink }}>Maiores lançamentos</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {items.map((tx) => (
          <li key={tx.id} data-testid="alert-largest-tx" style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: `1px solid ${T.grayLight}`, ...G, fontSize: 14, color: T.ink }}>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
        <Figure label="Gasto" value={moneyRound(b.spent)} testId="alert-spent" />
        <Figure label="Orçamento" value={moneyRound(b.limit)} testId="alert-limit" />
        {exceeded
          ? <Figure label="Passou" value={moneyRound(b.over_by)} color={T.red} testId="alert-over" />
          : <Figure label="Ainda cabe" value={moneyRound(b.remaining)} color={T.green} testId="alert-remaining" />}
      </div>
      <div style={{ height: 8, borderRadius: 999, background: T.grayLight }}>
        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: tone.dot }} />
      </div>
      <div data-testid="alert-days" style={{ ...G, fontSize: 12, color: T.inkLight }}>
        {b.per_day ? `${days} · cerca de ${moneyRound(b.per_day)} por dia` : days}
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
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
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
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
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
      <Figure label="Entrou" value={moneyRound(r.income)} testId="alert-entrou" />
      <Figure label="Saiu" value={moneyRound(r.expenses)} testId="alert-saiu" />
      <Figure label="Resultado" value={moneyRound(r.result)} color={T.green} testId="alert-resultado" />
    </div>
  );
}

/** "Em dia": cada categoria com o gasto do mês e a média; tocar abre os lançamentos dela. */
function OnTrackBody({ alert, month, onOpenCategory }) {
  const base = baselineText(alert.on_track_baseline_months);
  return (
    <>
      <div style={{ ...G, fontSize: 13, color: T.inkLight }}>
        Gasto de {month} até hoje{base ? ` · média de ${base}` : ""}
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {alert.on_track_categories?.map((row) => (
          <li key={row.category.tag_id} style={{ borderTop: `1px solid ${T.grayLight}` }}>
            <button
              type="button"
              data-testid="alert-ontrack-category"
              onClick={() => onOpenCategory(row.category.tag_id)}
              style={{ ...G, display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 0", minHeight: 44, border: "none", background: "none", cursor: "pointer", fontSize: 14, color: T.ink, textAlign: "left" }}
            >
              <span>{row.category.name}</span>
              <span>
                <b style={{ ...MONEY }}>{moneyRound(row.spent)}</b>
                <span style={{ color: T.inkLight }}> · média {moneyRound(row.average)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Ações do detalhe de um aviso: um ARRAY, para entrarem mais botões sem mudar o desenho
 * ("Ajustar orçamento" #377, "Ignorar este mês" #379, "Avisar se passar de R$ X por dia" #380).
 * Cada item: `{ key, label, variant: "primary" | "secondary", onRun }`; a ordem do array é a da tela.
 */
export function alertActions(alert, { onOpenTransactions, onAdjustBudget = null }) {
  const actions = [];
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
    <div data-testid="alert-actions" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto", paddingTop: 8 }}>
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={a.onRun}
          style={{ ...G, minHeight: 44, borderRadius: 10, padding: "0 14px", fontSize: 14, fontWeight: 700, cursor: "pointer", border: a.variant === "primary" ? "none" : `1px solid ${T.border}`, background: a.variant === "primary" ? T.ink : T.surface, color: a.variant === "primary" ? "#fff" : T.ink }}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

function AlertDetail({ alert, month, actionsReady, onAdjustBudget, onBack, onOpenTransactions, showBack = true }) {
  const actions = alertActions(alert, { onOpenTransactions, onAdjustBudget });
  let body = null;
  if (alert.type === "budget_exceeded" || alert.type === "budget_near_limit") body = <BudgetBody alert={alert} />;
  else if (alert.type === "category_above_average") body = <TrendBody alert={alert} />;
  else if (alert.type === "spending_above_income") body = <IncomeBody alert={alert} />;
  else if (alert.type === "result_on_track") body = <ResultBody alert={alert} />;
  else if (alert.type === "categories_on_track") body = <OnTrackBody alert={alert} month={month} onOpenCategory={onOpenTransactions} />;
  return (
    <div data-testid="alert-detail" style={{ display: "flex", flexDirection: "column", gap: 16, minHeight: "100%" }}>
      {showBack ? (
        <button
          type="button"
          onClick={onBack}
          style={{ ...G, alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 4, minHeight: 44, padding: 0, border: "none", background: "none", cursor: "pointer", fontSize: 13, color: T.inkMid }}
        >
          <ChevronLeft size={16} aria-hidden /> Avisos
        </button>
      ) : null}
      <LevelChip level={alert.level} wide={showBack} />
      <h3 style={{ ...G, margin: 0, fontSize: 20, fontWeight: 700, color: T.ink }}>
        <Headline alert={alert} />
      </h3>
      {body}
      <LargestTransactions items={alert.largest_transactions} />
      {/* As ações ficam ancoradas embaixo (margin-top: auto): quando entram, depois da leitura dos
          orçamentos, nada do que já está na tela se desloca. */}
      {actionsReady ? <AlertActions actions={actions} /> : null}
    </div>
  );
}

/**
 * Gaveta A: lista por nível → detalhe na MESMA gaveta. No computador é o painel lateral; no
 * celular, a folha que sobe de baixo (`BottomSheet`). Esc fecha, o foco fica preso dentro e volta
 * ao card ao fechar (as duas primitivas já cuidam disso).
 *
 * `alertId` = aviso aberto no detalhe (`null` = a lista).
 */
export function AlertsDrawer({ response, organizationId = null, alertId, isMobile, onSelect, onClose, onNav }) {
  const alerts = response.alerts;
  const selected = alertId ? alerts.find((a) => a.id === alertId) ?? null : null;
  const month = monthName(response.as_of_date);
  const title = `Avisos de ${month}`;
  const openTransactions = (tagId) => {
    onNav("transactions", transactionsNavOpts(response, tagId));
    onClose();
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
  const content = selected
    ? <AlertDetail alert={selected} month={month} actionsReady={actionsReady} onAdjustBudget={canAdjust ? () => setAdjusting(true) : null} onBack={() => onSelect(null)} onOpenTransactions={openTransactions} showBack={!isMobile} />
    : <AlertsList alerts={alerts} onOpen={onSelect} showHint={!isMobile} positive={isAllClear(response) && !alerts.some((a) => a.level === "on_track") ? positiveText(response) : null} />;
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
        <BottomSheet native tall={Boolean(selected)} title={selected ? "Aviso" : title} ariaLabel={title}
          subtitle={selected ? null : "Toque num aviso para ver o detalhe"}
          back={selected ? { label: "Avisos", onClick: () => onSelect(null) } : null}
          testIdPrefix="alerts-sheet" trapFocus={!dialog} dismissible={!dialog} contentKey={selected?.id ?? "list"} onClose={onClose}>
          {content}
        </BottomSheet>
        {dialog}
      </>
    );
  }
  return (
    <>
      <SideDrawer title={title} width={460} testId="alerts-drawer" view={selected?.id ?? "list"} onClose={onClose}>
        {content}
      </SideDrawer>
      {dialog}
    </>
  );
}
