import React, { useEffect, useMemo } from "react";
import { Breadcrumb } from "../../components/primitives";
import { SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { useFinclaPages } from "../../routing/finclaPageContext.jsx";
import { T } from "../../tokens";
import { G, S } from "../../typography";
import { BALANCE_TONES } from "./overviewTones.js";
import { useOverviewAction } from "./useOverviewAction.js";
import { readShape, writeShape } from "./dashboardShape.js";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { ConversionReceipt } from "./MoneyBits.jsx";
import { DashboardPeriodSelector } from "./DashboardPeriodSelector.jsx";

/** As frases que comparam o gasto do período (convertido, em duas moedas) com o previsto. */
const CONVERTED_STATEMENTS = new Set(["above-forecast", "calm-month"]);

/**
 * Botão de contorno (estado urgente) ou link "Ver … →" (os demais) da ação do estado.
 * Compartilhado pelo topo (computador) e pelo card (celular).
 */
export function StatementAction({ action, tone, onRun, pending = false, fullWidth = false, testId = "overview-statement-action" }) {
  if (!action) return null;
  const colors = BALANCE_TONES[tone] ?? BALANCE_TONES.neutral;
  if (action.style === "button") {
    return (
      <button
        type="button"
        data-testid={testId}
        disabled={pending}
        onClick={() => onRun(action)}
        style={{
          ...G,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: fullWidth ? 44 : 32,
          width: fullWidth ? "100%" : undefined,
          padding: "0 12px",
          border: `1px solid ${colors.strong}`,
          borderRadius: fullWidth ? 10 : 8,
          background: "transparent",
          color: colors.strong,
          fontSize: fullWidth ? 14 : 13,
          fontWeight: 600,
          cursor: pending ? "default" : "pointer",
          opacity: pending ? 0.6 : 1,
        }}
      >
        {pending ? "Salvando…" : action.label}
      </button>
    );
  }
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => onRun(action)}
      style={{
        ...G,
        minHeight: fullWidth ? 44 : undefined,
        padding: 0,
        border: "none",
        background: "none",
        color: T.blue,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      {action.label}
    </button>
  );
}

/**
 * Topo da Visão Geral. No computador: "Início" pequeno, a saudação no lugar do título, e
 * abaixo uma frase do estado em cinza com só o dado principal em negrito na cor do estado;
 * a ação fica ao lado da frase. No celular: só a saudação, em título grande (34 px) — a
 * frase repetiria o card e a ação vai para dentro dele.
 */
export function OverviewHeader({ vm }) {
  const { isMobile, greeting, statement, tone } = vm;
  const user = useFinclaPages()?.user;
  // Na visão do cliente a saudação é para ele: nunca o nome de quem está logado.
  const firstName = (vm.clientView ? vm.clientView.firstName : user?.first_name) || "";
  const { run, pending, error } = useOverviewAction(vm);
  // A frase do período encerrado leva o negrito no tom do RITMO (`strongTone`); as demais, no do saldo.
  const colors = BALANCE_TONES[statement?.strongTone ?? tone] ?? BALANCE_TONES.neutral;
  const status = vm.sections?.overview ?? "ready";
  const phase = useSkeletonGate(status === "loading", "header");
  const loading = status === "loading" || phase === "blank" || phase === "skeleton";
  const orgId = vm.organizationId;
  const hadStatement = useMemo(() => readShape(vm.shapeOrgId ?? orgId).hasStatement, [vm.shapeOrgId, orgId]);
  const hasStatement = Boolean(statement);
  // Troca de período com a frase do período novo ainda por vir: o lugar dela fica reservado (nada sobe e desce).
  const holdSpace = !loading && !statement && Boolean(vm.isRefreshing);
  useEffect(() => {
    if (orgId && !loading) writeShape(orgId, { hasStatement });
  }, [orgId, loading, hasStatement]);

  const periodSelector = (
    <DashboardPeriodSelector
      showArrows
      isMobile={isMobile}
      presetId={vm.periodPreset}
      onPresetChange={vm.setPeriodPreset}
      customStart={vm.customStart}
      customEnd={vm.customEnd}
      onCustomDatesChange={vm.onCustomDatesChange}
    />
  );

  return (
    <div
      data-testid="overview-header"
      style={{
        position: "relative",
        zIndex: 1,
        paddingTop: 4,
        display: "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems: isMobile ? "stretch" : "flex-start",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: isMobile ? 14 : 16,
      }}
    >
      <div style={{ flex: isMobile ? undefined : "1 1 520px", minWidth: 0 }}>
        {isMobile ? null : <Breadcrumb label="Início" />}
        <h1 style={{ margin: 0, lineHeight: 1.1, display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 7 }}>
          {/* tokens-ok: saudação, medida da prancha (700; line-height 1,15 / 1,2); não há papel de título de página em TYPE */}
          <span data-testid="overview-greeting" style={{ ...G, fontSize: isMobile ? 34 : 30, fontWeight: 700, lineHeight: isMobile ? 1.2 : 1.15, color: T.ink, letterSpacing: "-0.025em" }}>
            {firstName ? `${greeting},` : greeting}
          </span>
          {firstName ? <>{" "}<span style={{ ...S, fontSize: isMobile ? 36 : 32, color: T.ink }}>{firstName}</span></> : null}
        </h1>
        {isMobile || !(loading || holdSpace) || !hadStatement ? null : (
          <SkelPhase.Provider value={loading ? phase : "skeleton"}>
            <p data-testid="overview-statement-skeleton" aria-busy="true" style={{ ...G, margin: "6px 0 0", fontSize: 16, lineHeight: 1.6 }}>
              <SkelText sample="Sua conta está no azul neste mês e nada pede atenção hoje." />
            </p>
          </SkelPhase.Provider>
        )}
        {/* O esmaecer da troca de período fica num contêiner: a animação de entrada (`fincla-data-in`, fill both) do <p> prenderia a opacidade em 1 por cima do inline. */}
        {isMobile || loading || !statement ? null : (
          <div data-testid="overview-statement-dim" style={vm.dimStyle}>
            <p data-testid="overview-statement" className={phase === "enter" ? "fincla-data-in" : undefined} style={{ ...G, margin: "6px 0 0", fontSize: 16, lineHeight: 1.6, color: T.inkLight }}>
              {statement.segments.map((s, i) =>
                s.strong ? (
                  <b key={i} style={{ fontWeight: 600, color: colors.strong }}>{s.text}</b>
                ) : (
                  <React.Fragment key={i}>{s.text}</React.Fragment>
                ),
              )}
              {statement.action ? (
                <span style={{ marginLeft: 10, verticalAlign: "middle" }}>
                  <StatementAction action={statement.action} tone={tone} onRun={run} pending={pending} />
                </span>
              ) : null}
            </p>
          </div>
        )}
        {/* A frase sai do gasto convertido: sem o recibo ao lado ela afirmaria um número sem origem. */}
        {isMobile || !CONVERTED_STATEMENTS.has(statement?.id) ? null : (
          <ConversionReceipt testId="overview-statement-receipt" text={vm.periodMoney?.expenseReceipt} style={{ marginTop: 2 }} />
        )}
        {error && !isMobile ? <div role="alert" style={{ ...G, fontSize: 12, color: T.red, marginTop: 4 }}>{error}</div> : null}
      </div>
      {periodSelector}
      {/* Barra de direção da troca de período: absoluta, ocupa espaço nenhum (nada se move). */}
      <div
        className="fincla-loadbar"
        aria-hidden="true"
        data-testid="period-loadbar"
        style={{ position: "absolute", left: 0, right: 0, bottom: -8, height: 2, borderRadius: 2, visibility: vm.showLoadbar ? "visible" : "hidden", pointerEvents: "none" }}
      />
    </div>
  );
}
