import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Card } from "../../components/primitives";
import { SkelBlock, SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { fmtAbs as fmtAbsIn, fmtSgn as fmtSgnIn } from "../../formatters.js";
import { UNKNOWN_MONEY } from "../../money/useBaseCurrencyMoney.js";
import { GoalReserveBreakdown } from "../goals/GoalReserveBreakdown.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { VERDICT_LABEL } from "./overviewRules.js";
import { BALANCE_TONES, RHYTHM_COLORS } from "./overviewTones.js";
import { AlertsBlock } from "./AlertsCard.jsx";
import { StatementAction } from "./OverviewHeader.jsx";
import { useOverviewAction } from "./useOverviewAction.js";
import { readHeight, readShape, widthBucket, writeHeight, writeShape } from "./dashboardShape.js";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
import { SectionError } from "./SectionError.jsx";

/** Status de uma parte do card: o esqueleto fica até o dado chegar (e ao menos 300 ms depois de visível). */
function useLoadingPhase(vm, key) {
  const status = vm.sections?.[key] ?? "ready";
  const phase = useSkeletonGate(status === "loading", `main-${key}`);
  const skeleton = status === "loading" || phase === "blank" || phase === "skeleton";
  return { skeleton, phase, enter: phase === "enter", error: status === "error" && !skeleton };
}


const LABEL = { ...G, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight };

/** Saldo com o sinal visível quando negativo (`fmtAbs` esconderia o menos). */
const signed = (amount, currency) => (amount < 0 ? fmtSgnIn(amount, currency) : fmtAbsIn(amount, currency));

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Etiqueta do veredito (Bom / Atenção / Urgente). Veredito neutro não tem etiqueta. */
function VerdictChip({ verdict, tone, skeleton = false }) {
  if (skeleton) {
    return (
      <SkelText sample={"\u25CF Atenção"} style={{ ...G, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700 }} />
    );
  }
  const label = VERDICT_LABEL[verdict];
  if (!label) return null;
  const colors = BALANCE_TONES[tone];
  return (
    <span
      data-testid="overview-verdict"
      style={{ ...G, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, background: colors.chipBg, color: colors.chipFg, fontSize: 12, fontWeight: 700 }}
    >
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: "50%", background: colors.dot }} />
      {label}
    </span>
  );
}

/** O "?" da barra: explica a marca de hoje. Abre ao passar o mouse, focar ou tocar. */
function IncomeTip({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        aria-label="O que é a marca na barra"
        aria-describedby={open ? "overview-income-tip" : undefined}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={{ ...G, width: 20, height: 20, padding: 0, border: `1px solid ${T.borderHov}`, borderRadius: "50%", background: "none", color: T.inkLight, fontSize: 11, fontWeight: 700, cursor: "help" }}
      >
        ?
      </button>
      {open ? (
        <span
          id="overview-income-tip"
          role="tooltip"
          style={{ ...G, position: "absolute", left: "50%", bottom: 28, transform: "translateX(-50%)", width: 260, padding: "10px 12px", borderRadius: 10, background: T.ink, color: T.darkText, fontSize: 12, lineHeight: 1.5, boxShadow: T.lg, zIndex: 5 }}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}

/** Saldo total: um número, ou um saldo por moeda (nunca uma soma entre moedas). */
function BalanceTotal({ vm, skeleton = false }) {
  const { accountBalances, isMobile } = vm;
  const list = accountBalances.list;
  const size = isMobile ? "2.6rem" : "3.25rem";
  if (skeleton) {
    return (
      <div style={{ ...MONEY, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.03em" }}>
        <SkelText sample="00.000,00" />
      </div>
    );
  }
  if (!list || list.length === 0) {
    return <div style={{ ...MONEY, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.03em", color: T.ink }}>{UNKNOWN_MONEY}</div>;
  }
  const rowSize = list.length > 1 ? (isMobile ? "1.8rem" : "2.1rem") : size;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {list.map(({ currency, amount }) => (
        <div
          key={currency}
          data-testid={`overview-balance-${currency}`}
          style={{ ...MONEY, fontWeight: 600, fontSize: rowSize, lineHeight: 1.05, letterSpacing: "-0.03em", color: amount < 0 ? T.red : T.ink }}
        >
          {signed(amount, currency)}
        </div>
      ))}
    </div>
  );
}

function AccountRow({ account, last, skeleton = false }) {
  if (skeleton) {
    return (
      <li style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${T.grayLight}`, borderBottom: last ? `1px solid ${T.grayLight}` : undefined }}>
        <span style={{ ...G, flex: 1, minWidth: 0, fontSize: 14 }}><SkelText sample="Conta corrente · Banco" /></span>
        <span style={{ ...MONEY, fontSize: 14, fontWeight: 600 }}><SkelText sample="0.000,00" /></span>
      </li>
    );
  }
  const negative = typeof account.balance === "number" && account.balance < 0;
  return (
    <li
      data-testid="overview-account-row"
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${T.grayLight}`, borderBottom: last ? `1px solid ${T.grayLight}` : undefined }}
    >
      <span style={{ ...G, flex: 1, minWidth: 0, fontSize: 14, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {account.name}
        {account.institution ? <span style={{ color: T.inkGhost }}> · {account.institution}</span> : null}
      </span>
      <span style={{ ...MONEY, fontSize: 14, fontWeight: 600, color: negative ? T.red : T.ink }}>
        {typeof account.balance === "number" ? signed(account.balance, account.currency) : UNKNOWN_MONEY}
      </span>
    </li>
  );
}

/** "Soma de N contas" e a lista das contas que entram no total. */
function AccountsList({ vm, skeleton = false }) {
  const { accountBalances } = vm;
  const shapeRows = useMemo(() => readShape(vm.shapeOrgId ?? vm.organizationId).accounts, [vm.shapeOrgId, vm.organizationId]);  if (skeleton) {
    return (
      <>
        <div style={{ ...G, fontSize: 13 }}><SkelText sample="Soma de 2 contas" /></div>
        {shapeRows > 0 ? (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, maxWidth: 380 }}>
            {Array.from({ length: shapeRows }, (_, i) => <AccountRow key={i} skeleton last={i === shapeRows - 1} />)}
          </ul>
        ) : null}
      </>
    );
  }
  const { count, rows, list } = accountBalances;
  const currencies = list?.length ?? 0;
  let caption = null;
  if (count > 0) {
    caption = currencies > 1 ? `${plural(count, "conta", "contas")} em ${currencies} moedas` : `Soma de ${plural(count, "conta", "contas")}`;
  }
  return (
    <>
      {caption ? <div data-testid="overview-accounts-caption" style={{ ...G, fontSize: 13, color: T.inkLight }}>{caption}</div> : null}
      {rows.length > 0 ? (
        <ul data-testid="overview-accounts" style={{ listStyle: "none", margin: 0, padding: 0, maxWidth: 380 }}>
          {rows.map((a, i) => <AccountRow key={a.id} account={a} last={i === rows.length - 1} />)}
        </ul>
      ) : null}
    </>
  );
}

/** Entrou · Saiu · Resultado do período — a única vez que aparecem na tela. */
export function PeriodStats({ vm, skeleton = false, enter = false }) {
  const { isMobile, fmtAbs, fmtSgn, inc, exp, balance, totalsKnown, periodHasToday, periodInOneMonth, statementMonth, kpiPeriodPhrase, isPeriodWithoutActivity } = vm;
  const monthLabel = `${statementMonth.charAt(0).toUpperCase()}${statementMonth.slice(1)}`;
  const heading = periodHasToday && periodInOneMonth ? `${monthLabel} até hoje` : kpiPeriodPhrase;
  const resultLabel = periodInOneMonth ? "Resultado do mês" : "Resultado do período";
  const SKEL_VALUE = <SkelText sample="0.000,00" />;
  const stat = (label, value, color = T.ink, testId) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={{ ...G, fontSize: isMobile ? 12 : 13, color: T.inkLight }}>{label}</span>
      {/* Dinheiro nunca parte linha: "R$" numa linha e o número na outra lê como dois valores.
          No celular o número encolhe (16px, como na prancha) em vez de quebrar. */}
      <span data-testid={skeleton ? undefined : testId} style={{ ...MONEY, fontSize: isMobile ? 16 : 22, fontWeight: 600, color, whiteSpace: "nowrap" }}>{skeleton ? SKEL_VALUE : value}</span>
    </div>
  );
  return (
    <>
      <div className={enter ? "fincla-data-in" : undefined} style={LABEL}>{skeleton ? <SkelText sample="Novembro até hoje" /> : heading}</div>
      {isPeriodWithoutActivity && !skeleton ? (
        <div data-testid="overview-no-activity" style={{ ...G, fontSize: 14, lineHeight: 1.5, color: T.inkLight }}>
          Ainda sem lançamentos neste período. Entradas e saídas aparecem aqui assim que você registrar.
        </div>
      ) : (
        <div data-testid="dashboard-headline-resultado" className={enter ? "fincla-data-in" : undefined} style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(3, auto)" : "repeat(3, minmax(0, 1fr))", justifyContent: isMobile ? "space-between" : undefined, gap: 12 }}>
          {stat("Entrou", totalsKnown ? fmtAbs(inc) : UNKNOWN_MONEY, T.ink, "overview-entrou")}
          {stat("Saiu", totalsKnown ? fmtAbs(exp) : UNKNOWN_MONEY, T.ink, "overview-saiu")}
          {stat(
            resultLabel,
            !totalsKnown ? UNKNOWN_MONEY : balance === 0 ? fmtAbs(0) : fmtSgn(balance),
            totalsKnown && balance < 0 ? T.red : T.ink,
            "overview-resultado",
          )}
        </div>
      )}
    </>
  );
}

/**
 * "R$ X de R$ <renda> da sua renda": a barra segue o TOM DO RITMO (verde / âmbar / vermelho),
 * que mede gasto contra previsto — não a cor do card, que mede o saldo. A marca é o previsto
 * até hoje. Sem renda no perfil, o convite para informá-la.
 */
function IncomeBar({ vm, skeleton = false, enter = false }) {
  const { fmtAbs, exp, totalsKnown, monthlyIncome, pace, paceTone, periodInOneMonth, onNav } = vm;
  // Sessão ainda carregando: a renda declarada não chegou, então nem o convite nem a barra se sabem — esqueleto da barra.
  if (skeleton && vm.sessionPending) {
    return (
      <div data-testid="overview-income-skeleton" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ ...G, display: "flex", alignItems: "center", gap: 6, fontSize: 14, flexWrap: "wrap" }}>
          <span><SkelText sample="0.000,00 de 0.000,00 da sua renda" /></span>
          <span style={{ width: 20, height: 20 }} />
        </div>
        <div style={{ position: "relative", height: 10, borderRadius: 999, background: T.grayLight }} />
      </div>
    );
  }
  if (monthlyIncome === null || monthlyIncome <= 0) {
    return (
      <div data-testid="overview-income-invite" style={{ ...G, fontSize: 14, color: T.inkMid }}>
        <button
          type="button"
          onClick={() => onNav("profile")}
          style={{ ...G, padding: 0, border: "none", background: "none", color: T.blue, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
        >
          Informe sua renda
        </button>
        {" "}para ver quanto dela você já gastou.
      </div>
    );
  }
  // A régua é mensal: um período que cruza meses não tem renda definida.
  if (!periodInOneMonth) return null;
  if (skeleton) {
    return (
      <div data-testid="overview-income-skeleton" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ ...G, display: "flex", alignItems: "center", gap: 6, fontSize: 14, flexWrap: "wrap" }}>
          <span><SkelText sample="0.000,00 de 0.000,00 da sua renda" /></span>
          <span style={{ width: 20, height: 20 }} />
        </div>
        <div style={{ position: "relative", height: 10, borderRadius: 999, background: T.grayLight }} />
      </div>
    );
  }
  const periodIncome = pace?.periodIncome ?? monthlyIncome;
  const fillPct = pace && totalsKnown ? Math.min(100, Math.max(0, (exp / periodIncome) * 100)) : 0;
  const markPct = pace ? Math.min(100, Math.max(0, (pace.expected / pace.periodIncome) * 100)) : null;
  const tip = pace
    ? `Renda é o valor mensal que você informou no perfil. A marca na barra mostra quanto teria saído até hoje se você gastasse por igual todos os dias: ${fmtAbs(pace.expected)}.`
    : "Renda é o valor mensal que você informou no perfil.";
  return (
    <div data-testid="overview-income-bar" className={enter ? "fincla-data-in" : undefined} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ ...G, display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: T.inkMid, flexWrap: "wrap" }}>
        <span>
          <b style={{ color: T.ink, ...MONEY }}>{totalsKnown ? fmtAbs(exp) : UNKNOWN_MONEY}</b> de <span style={MONEY}>{fmtAbs(periodIncome)}</span> da sua renda
        </span>
        <IncomeTip text={tip} />
      </div>
      <div style={{ position: "relative", height: 10, borderRadius: 999, background: T.grayLight }}>
        <div
          className="fincla-income-fill"
          className="fincla-income-fill"
          data-testid="overview-income-fill"
          data-tone={paceTone ?? "none"}
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${fillPct}%`, borderRadius: 999, background: paceTone ? RHYTHM_COLORS[paceTone] : T.inkFaint, transition: "width var(--mo-panel, 300ms) var(--mo-panel-ease, ease), background-color var(--mo-fast, 120ms) var(--mo-fast-ease, ease-out)" }}
        />
        {markPct === null ? null : (
          <div className="fincla-income-mark" data-testid="overview-income-mark" aria-hidden style={{ position: "absolute", left: `${markPct}%`, top: -4, width: 2, height: 18, background: T.ink, transition: "left var(--mo-panel, 300ms) var(--mo-panel-ease, ease)" }} />
        )}
      </div>
    </div>
  );
}

/**
 * Seção "card principal": veredito, Saldo total, contas e Entrou · Saiu · Resultado, com o
 * degradê do TOM DO SALDO. Sem botões de ação no computador (a ação vive ao lado da frase do
 * topo); no celular a ação do estado entra aqui, no fim do card.
 */
export function MainCard({ vm }) {
  const { isMobile, tone, verdict, statement, reserve, onNav, apiFailedNoSummary } = vm;
  const colors = BALANCE_TONES[tone] ?? BALANCE_TONES.neutral;
  const { run, pending, error } = useOverviewAction(vm);
  const overviewGate = useLoadingPhase(vm, "overview");
  const balanceGate = useLoadingPhase(vm, "balance");
  const statsGate = useLoadingPhase(vm, "stats");
  const alertsGate = useLoadingPhase(vm, "alerts");
  // A divisão "disponível × reservado" só existe para quem tem metas: o esqueleto reserva o espaço dela quando
  // na última visita (nesta largura) ela existia, e a medida é guardada a cada leitura.
  const shapeOrg = vm.shapeOrgId ?? vm.organizationId;
  const reserveKey = `reserve:${widthBucket()}`;
  const reserveH = useMemo(() => readHeight(shapeOrg, reserveKey), [shapeOrg, reserveKey]);
  const reserveRef = useRef(null);
  useLayoutEffect(() => {
    const el = reserveRef.current?.querySelector?.("[data-testid=goal-reserve-breakdown]");
    if (balanceGate.skeleton || !shapeOrg) return;
    // marginTop de 10 px faz parte do espaço que ela ocupa
    if (el) writeHeight(shapeOrg, reserveKey, Math.round(el.getBoundingClientRect().height) + 10);
    else if (reserve === null || reserve === undefined) writeHeight(shapeOrg, reserveKey, 0);
  });
  const orgForShape = vm.organizationId;
  const hasAction = Boolean(isMobile && statement?.action);
  useEffect(() => {
    if (orgForShape && isMobile && !overviewGate.skeleton) writeShape(orgForShape, { hasAction });
  }, [orgForShape, isMobile, overviewGate.skeleton, hasAction]);
  const anySkeleton = overviewGate.skeleton || balanceGate.skeleton || statsGate.skeleton || alertsGate.skeleton;
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? vm.organizationId, `main${isMobile ? "-m" : ""}`, { skeleton: anySkeleton, hidden: [overviewGate, balanceGate, statsGate, alertsGate].every((g) => !g.skeleton || g.phase === "blank") });
  const gradient = tone === "neutral" || overviewGate.skeleton ? T.surface : `radial-gradient(120% 160% at 0% 0%, ${colors.gradient} 0%, ${T.surface} 55%)`;

  return (
    <Card
      data-testid="dashboard-main-card"
      data-tone={tone}
      style={{
        padding: isMobile ? 16 : "24px 28px",
        borderRadius: 16,
        background: gradient,
        display: "grid",
        gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(320px, 1fr))",
        gap: isMobile ? 18 : 28,
        position: "relative",
        zIndex: 1,
        minHeight: anySkeleton ? minHeight : undefined,
        // A sobra do minHeight fica embaixo: sem isto as linhas da grade esticam (no celular, a coluna de baixo desce ao chegar o dado).
        alignContent: "start",
      }}
    >
      {sentinel}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
        <div>
          <SkelPhase.Provider value={overviewGate.phase}>
            <VerdictChip verdict={verdict} tone={tone} skeleton={overviewGate.skeleton} />
          </SkelPhase.Provider>
        </div>
        <div
          data-testid="dashboard-headline-saldo-conta"
          aria-busy={balanceGate.skeleton ? "true" : undefined}
          className={balanceGate.enter ? "fincla-data-in" : undefined}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={LABEL}>Saldo total</div>
          {balanceGate.error ? (
            <SectionError text="Não foi possível carregar o saldo." onRetry={vm.retry?.balance} minHeight={48} />
          ) : (
            <SkelPhase.Provider value={balanceGate.phase}>
              <BalanceTotal vm={vm} skeleton={balanceGate.skeleton} />
              <AccountsList vm={vm} skeleton={balanceGate.skeleton} />
            </SkelPhase.Provider>
          )}
        </div>
        <div ref={reserveRef} style={{ display: "contents" }}>
          {balanceGate.skeleton && reserveH > 0 ? (
            <div data-testid="goal-reserve-placeholder" aria-hidden="true" style={{ height: reserveH }} />
          ) : (
            <GoalReserveBreakdown view={reserve} />
          )}
        </div>
        <button
          type="button"
          onClick={() => onNav("planning", { area: "simulator" })}
          style={{ ...G, alignSelf: "flex-start", marginTop: 4, padding: 0, border: "none", background: "none", color: T.blue, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          Projeção do mês →
        </button>
      </div>

      <div data-testid="main-card-period" aria-busy={vm.isRefreshing ? "true" : undefined} style={{ ...vm.dimStyle, display: "flex", flexDirection: "column", gap: 14, minWidth: 0, borderLeft: isMobile ? "none" : `1px solid ${T.border}`, paddingLeft: isMobile ? 0 : 28, borderTop: isMobile ? `1px solid ${T.border}` : "none", paddingTop: isMobile ? 14 : 0 }}>
        {apiFailedNoSummary ? (
          <div role="status" style={{ ...G, fontSize: 14, lineHeight: 1.55, color: T.inkMid }}>
            <b style={{ color: T.ink }}>Dados do mês indisponíveis</b>
            <div>Não foi possível buscar o resumo na API. Verifique a conexão ou tente de novo em instantes.</div>
          </div>
        ) : (
          <SkelPhase.Provider value={statsGate.phase}>
            <PeriodStats vm={vm} skeleton={statsGate.skeleton} enter={statsGate.enter} />
            <IncomeBar vm={vm} skeleton={statsGate.skeleton} enter={statsGate.enter} />
          </SkelPhase.Provider>
        )}
        <AlertsBlock vm={vm} />
        {/* No celular a frase do topo some e a ação do estado vem para cá, logo abaixo dos
            avisos (o aviso que ela resolve). */}
        {isMobile && overviewGate.skeleton && readShape(vm.shapeOrgId ?? vm.organizationId).hasAction ? (
          <SkelPhase.Provider value={overviewGate.phase}>
            <div data-testid="overview-mobile-action-skeleton" aria-hidden="true"><SkelBlock height={44} radius={8} /></div>
          </SkelPhase.Provider>
        ) : null}
        {isMobile && !overviewGate.skeleton && statement?.action ? (
          <div data-testid="overview-mobile-action" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <StatementAction action={statement.action} tone={tone} onRun={run} pending={pending} fullWidth />
            {error ? <div role="alert" style={{ ...G, fontSize: 12, color: T.red }}>{error}</div> : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
