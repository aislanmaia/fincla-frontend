import React, { useLayoutEffect, useRef, useState } from "react";
import { Card } from "../../components/primitives";
import { fmtAbs as fmtAbsIn, fmtSgn as fmtSgnIn } from "../../formatters.js";
import { UNKNOWN_MONEY } from "../../money/useBaseCurrencyMoney.js";
import { GoalReserveBreakdown } from "../goals/GoalReserveBreakdown.jsx";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { VERDICT_LABEL } from "./overviewRules.js";
import { closedBalanceCaptionDate } from "./closedPeriod.js";
import { BALANCE_TONES, RHYTHM_COLORS } from "./overviewTones.js";
import { AlertsBlock } from "./AlertsCard.jsx";
import { StatementAction } from "./OverviewHeader.jsx";
import { ConversionReceipt, SideBySide } from "./MoneyBits.jsx";
import { useOverviewAction } from "./useOverviewAction.js";

const LABEL_MOBILE_SIZE = 11;
const LABEL = { ...G, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: T.inkLight };

/** Saldo com o sinal visível quando negativo (`fmtAbs` esconderia o menos). */
const signed = (amount, currency) => (amount < 0 ? fmtSgnIn(amount, currency) : fmtAbsIn(amount, currency));

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Etiqueta do veredito (Bom / Atenção / Urgente). Veredito neutro não tem etiqueta. Num período
 * encerrado (`closedLabel`) ela diz "Mês encerrado" / "Período encerrado", na cor do saldo.
 */
function VerdictChip({ verdict, tone, closedLabel = null }) {
  const label = closedLabel ?? VERDICT_LABEL[verdict];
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
function IncomeTip({ text, size = 20 }) {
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
        style={{ ...G, width: size, height: size, padding: 0, border: `1px solid ${T.borderHov}`, borderRadius: "50%", background: "none", color: T.inkLight, fontSize: 11, fontWeight: 700, cursor: "help" }}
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
function BalanceTotal({ vm }) {
  const { accountBalances, isMobile } = vm;
  const list = accountBalances.list;
  const size = isMobile ? "40px" : "52px";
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

/** Paleta do quadradinho de cada conta (a API ainda não guarda cor da conta): a cor sai do id, estável. */
const ACCOUNT_SWATCHES = [T.purple, T.blue, T.green, T.amber, T.blueBar, T.purpleBar];
const swatchFor = (id) => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ACCOUNT_SWATCHES[h % ACCOUNT_SWATCHES.length];
};

function AccountRow({ account, last }) {
  const negative = typeof account.balance === "number" && account.balance < 0;
  return (
    <li
      data-testid="overview-account-row"
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${T.grayLight}`, borderBottom: last ? `1px solid ${T.grayLight}` : undefined }}
    >
      <span data-testid="overview-account-swatch" aria-hidden style={{ flex: "0 0 8px", width: 8, height: 8, borderRadius: 2, background: swatchFor(account.id) }} />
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
function AccountsList({ vm }) {
  const { accountBalances } = vm;
  const { count, rows, list } = accountBalances;
  const currencies = list?.length ?? 0;
  let caption = null;
  if (count > 0) {
    const sum = currencies > 1 ? `${plural(count, "conta", "contas")} em ${currencies} moedas` : `Soma de ${plural(count, "conta", "contas")}`;
    // Período encerrado: a data do saldo vem logo abaixo do número ("em 31/10, último dia do período · soma de 2 contas").
    caption = vm.closedBalanceDate
      ? `em ${closedBalanceCaptionDate(vm.closedBalanceDate, vm.todayYmd)}, último dia do período · ${sum.charAt(0).toLowerCase()}${sum.slice(1)}`
      : sum;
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

/**
 * "O período começou com saldo de …": o saldo REAL no dia anterior ao início (`openingBalance`,
 * `GET /balances/summary?at_date=`), no mesmo critério do Saldo total. Só com uma moeda que é a
 * base (o resumo vem na base), totais conhecidos e período que inclui hoje. Enquanto o saldo da
 * nova data não chega, a linha não aparece (nunca mostra o número do período anterior). Num período
 * encerrado ela fecha com "e terminou com" o saldo do último dia (o Saldo total do card).
 */
function OpeningBalance({ vm }) {
  const { accountBalances, totalsKnown, periodHasToday, periodClosed, isPeriodWithoutActivity, openingBalance, baseCode, dashboardData } = vm;
  const list = accountBalances.list;
  if (!(periodHasToday || periodClosed) || !totalsKnown || isPeriodWithoutActivity || dashboardData?.isLoading) return null;
  if (openingBalance?.status !== "ready" || typeof openingBalance.amount !== "number") return null;
  if (!list || list.length !== 1 || !baseCode || list[0].currency !== baseCode) return null;
  const opening = openingBalance.amount;
  return (
    <div
      data-testid="overview-opening-balance"
      data-stale={openingBalance.stale ? "true" : undefined}
      style={{ ...G, fontSize: 13, color: T.inkLight, opacity: openingBalance.stale ? 0.5 : 1, transition: "opacity 0.2s" }}
    >
      O período começou com saldo de <b style={{ color: opening < 0 ? T.red : T.ink }}>{signed(opening, baseCode)}</b>
      {periodClosed ? <> e terminou com <b style={{ color: list[0].amount < 0 ? T.red : T.ink }}>{signed(list[0].amount, baseCode)}</b></> : null}
    </div>
  );
}

/** Entrou · Saiu · Resultado do período — a única vez que aparecem na tela. */
export function PeriodStats({ vm }) {
  const { isMobile, fmtAbs, fmtSgn, inc, exp, balance, totalsKnown, periodHasToday, periodInOneMonth, statementMonth, kpiPeriodPhrase, isPeriodWithoutActivity } = vm;
  // Sem cotação o total não existe: cada moeda é escrita ao lado da outra, nunca zero nem só a base.
  const split = !totalsKnown ? vm.periodMoney?.split ?? null : null;
  const monthLabel = `${statementMonth.charAt(0).toUpperCase()}${statementMonth.slice(1)}`;
  const heading = vm.periodClosed ? vm.closedName : periodHasToday && periodInOneMonth ? `${monthLabel} até hoje` : kpiPeriodPhrase;
  const resultLabel = isMobile ? "Resultado" : periodInOneMonth ? "Resultado do mês" : "Resultado do período";
  const stat = (label, value, color = T.ink, testId, wide = false) => (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 2 : 4, minWidth: 0 }}>
      <span style={{ ...G, fontSize: isMobile ? 12 : 13, color: T.inkLight }}>{label}</span>
      {/* Dinheiro nunca parte linha: "R$" numa linha e o número na outra lê como dois valores.
          No celular o número encolhe (16px, como na prancha) em vez de quebrar. */}
      <span data-testid={testId} style={{ ...MONEY, fontSize: wide ? (isMobile ? 14 : 17) : isMobile ? 16 : 22, fontWeight: 600, color, whiteSpace: wide ? "normal" : "nowrap" }}>{value}</span>
    </div>
  );
  return (
    <>
      {isMobile ? null : <div style={LABEL}>{heading}</div>}
      {isPeriodWithoutActivity ? (
        <div data-testid="overview-no-activity" style={{ ...G, fontSize: 14, lineHeight: 1.5, color: T.inkLight }}>
          {vm.periodClosed ? "Nenhum lançamento neste período." : "Ainda sem lançamentos neste período. Entradas e saídas aparecem aqui assim que você registrar."}
        </div>
      ) : (
        <div data-testid="dashboard-headline-resultado" style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(3, auto)" : "repeat(3, minmax(0, 1fr))", justifyContent: isMobile ? "space-between" : undefined, gap: isMobile ? 8 : 12, ...(isMobile ? { paddingTop: 10, borderTop: `1px solid ${T.grayLight}` } : null) }}>
          {stat("Entrou", split ? <SideBySide items={split} format={(r) => fmtAbsIn(r.income, r.currency)} /> : totalsKnown ? fmtAbs(inc) : UNKNOWN_MONEY, T.ink, "overview-entrou", Boolean(split))}
          {stat("Saiu", split ? <SideBySide items={split} format={(r) => fmtAbsIn(r.expenses, r.currency)} /> : totalsKnown ? fmtAbs(exp) : UNKNOWN_MONEY, T.ink, "overview-saiu", Boolean(split))}
          {stat(
            resultLabel,
            split ? <SideBySide items={split} format={(r) => signed(r.result, r.currency)} /> : !totalsKnown ? UNKNOWN_MONEY : balance === 0 ? fmtAbs(0) : fmtSgn(balance),
            totalsKnown && balance < 0 ? T.red : T.ink,
            "overview-resultado",
            Boolean(split),
          )}
        </div>
      )}
      {split && !isPeriodWithoutActivity ? (
        <ConversionReceipt
          testId="overview-split-note"
          text="Não deu para converter as moedas agora: cada uma aparece separada, sem somar."
        />
      ) : null}
    </>
  );
}

/**
 * "R$ X de R$ <renda> da sua renda": a barra segue o TOM DO RITMO (verde / âmbar / vermelho),
 * que mede gasto contra previsto — não a cor do card, que mede o saldo. A marca é o previsto
 * até hoje. Sem renda no perfil, o convite para informá-la.
 */
function IncomeBar({ vm }) {
  const { fmtAbs, exp, totalsKnown, monthlyIncome, pace, paceTone, periodInOneMonth, onNav, isMobile, isPeriodWithoutActivity } = vm;
  const split = !totalsKnown ? vm.periodMoney?.split ?? null : null;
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
  // Sem lançamentos a barra "0 de renda" compararia um gasto que não existe (#383); o convite acima fica.
  if (isPeriodWithoutActivity) return null;
  const periodIncome = pace?.periodIncome ?? monthlyIncome;
  const fillPct = pace && totalsKnown ? Math.min(100, Math.max(0, (exp / periodIncome) * 100)) : 0;
  const markPct = pace ? Math.min(100, Math.max(0, (pace.expected / pace.periodIncome) * 100)) : null;
  // O "previsto até hoje" da marca só vale para o período em andamento; no encerrado fica a definição da renda.
  const tip = pace && !vm.periodClosed
    ? `Renda é o valor mensal que você informou no perfil. A marca na barra mostra quanto teria saído até hoje se você gastasse por igual todos os dias: ${fmtAbs(pace.expected)}.`
    : "Renda é o valor mensal que você informou no perfil.";
  const text = (
    <div data-testid="overview-income-text" style={{ ...G, display: "flex", alignItems: "center", gap: 6, fontSize: isMobile ? 13 : 14, color: T.inkMid, flexWrap: "wrap" }}>
      <span>
        <b style={{ color: T.ink, ...MONEY }}>{split ? <SideBySide items={split} format={(r) => fmtAbsIn(r.expenses, r.currency)} /> : totalsKnown ? fmtAbs(exp) : UNKNOWN_MONEY}</b> de <span style={MONEY}>{fmtAbs(periodIncome)}</span> da sua renda
      </span>
      <IncomeTip text={tip} size={isMobile ? 24 : 20} />
    </div>
  );
  return (
    <div data-testid="overview-income-bar" style={{ display: "flex", flexDirection: "column", gap: isMobile ? 10 : 8 }}>
      {isMobile ? null : text}
      <div data-testid="overview-income-track" style={{ position: "relative", height: isMobile ? 8 : 10, borderRadius: 999, background: T.grayLight, marginTop: isMobile ? 4 : 0 }}>
        <div
          data-testid="overview-income-fill"
          data-tone={paceTone ?? "none"}
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${fillPct}%`, borderRadius: 999, background: paceTone ? RHYTHM_COLORS[paceTone] : T.inkFaint, transition: "width 0.6s" }}
        />
        {markPct === null ? null : (
          <div data-testid="overview-income-mark" aria-hidden style={{ position: "absolute", left: `${markPct}%`, top: -4, width: 2, height: isMobile ? 16 : 18, background: T.ink }} />
        )}
      </div>
      {isMobile ? text : null}
    </div>
  );
}

/**
 * Seção "card principal": veredito, Saldo total, contas e Entrou · Saiu · Resultado, com o
 * degradê do TOM DO SALDO. Sem botões de ação no computador (a ação vive ao lado da frase do
 * topo); no celular a ação do estado entra aqui, logo abaixo do aviso que ela resolve.
 */
/** Largura mínima de cada coluna do card; abaixo de duas delas (+ vão e margens) o card empilha. */
const STACK_BELOW = 724;

/** Largura do card medida no navegador; 0 enquanto não se sabe (então fica lado a lado). */
function useMeasuredWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setWidth(el.offsetWidth || 0);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export function MainCard({ vm }) {
  const { isMobile, tone, verdict, statement, reserve, onNav, apiFailedNoSummary } = vm;
  const colors = BALANCE_TONES[tone] ?? BALANCE_TONES.neutral;
  const { run, pending, error } = useOverviewAction(vm);
  const alertsShown = Boolean(vm.signals?.alertsResponse);
  const frameRef = useRef(null);
  const width = useMeasuredWidth(frameRef);
  const stacked = isMobile || (width > 0 && width < STACK_BELOW);
  const gradient = tone === "neutral" ? T.surface : `radial-gradient(${isMobile ? "120% 120%" : "120% 160%"} at 0% 0%, ${colors.gradient} 0%, ${T.surface} 55%)`;

  // No celular a frase do topo some e a ação do estado vem para cá, logo abaixo das linhas de
  // aviso (o aviso que ela resolve) e antes de "Ver detalhes". Clicar nela não abre a gaveta.
  const mobileAction = isMobile && statement?.action ? (
    <div data-testid="overview-mobile-action" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <StatementAction action={statement.action} tone={tone} onRun={run} pending={pending} fullWidth />
      {error ? <div role="alert" style={{ ...G, fontSize: 12, color: T.red }}>{error}</div> : null}
    </div>
  ) : null;

  const balanceBlock = (
    <div data-testid="dashboard-headline-saldo-conta" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={isMobile ? { ...LABEL, fontSize: LABEL_MOBILE_SIZE } : LABEL}>Saldo total</div>
      <BalanceTotal vm={vm} />
      {isMobile ? (
        // Celular sem a lista de contas, mas o saldo de um período encerrado precisa dizer de que dia é.
        vm.closedBalanceDate ? (
          <div data-testid="overview-closed-date" style={{ ...G, fontSize: 12, color: T.inkLight }}>
            em {closedBalanceCaptionDate(vm.closedBalanceDate, vm.todayYmd)}, último dia do período
          </div>
        ) : null
      ) : <AccountsList vm={vm} />}
    </div>
  );

  return (
    <div ref={frameRef} data-testid="overview-main-card-frame">
      <Card
        data-testid="dashboard-main-card"
        data-tone={tone}
        style={{
          padding: isMobile ? 18 : "24px 28px",
          borderRadius: 16,
          background: gradient,
          display: "grid",
          gridTemplateColumns: stacked ? "1fr" : "1fr 1fr",
          gap: isMobile ? 10 : 28,
          position: "relative",
          zIndex: 1,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 10 : 12, minWidth: 0 }}>
          <div><VerdictChip verdict={verdict} tone={tone} closedLabel={vm.closedChipLabel} /></div>
          {balanceBlock}
          {vm.periodClosed ? null : <GoalReserveBreakdown view={reserve} />}
          {isMobile ? null : (
            <button
              type="button"
              onClick={() => onNav("planning", { area: "simulator" })}
              style={{ ...G, alignSelf: "flex-start", marginTop: 4, padding: 0, border: "none", background: "none", color: T.blue, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
            >
              Projeção do mês →
            </button>
          )}
        </div>

        <div
          data-testid="overview-card-right-column"
          style={{ display: "flex", flexDirection: "column", gap: isMobile ? 10 : 14, minWidth: 0, borderLeft: stacked ? "none" : `1px solid ${T.border}`, paddingLeft: stacked ? 0 : 28 }}
        >
          {apiFailedNoSummary ? (
            <div role="status" style={{ ...G, fontSize: 14, lineHeight: 1.55, color: T.inkMid }}>
              <b style={{ color: T.ink }}>Dados do mês indisponíveis</b>
              <div>Não foi possível buscar o resumo na API. Verifique a conexão ou tente de novo em instantes.</div>
            </div>
          ) : (
            <>
              <PeriodStats vm={vm} />
              {isMobile ? null : <OpeningBalance vm={vm} />}
              <IncomeBar vm={vm} />
              {/* Um recibo cobre Entrou, Saiu, Resultado e a barra: todos saem do mesmo total convertido. */}
              {vm.isPeriodWithoutActivity ? null : <ConversionReceipt text={vm.periodMoney?.receipt} />}
            </>
          )}
          <AlertsBlock vm={vm} afterLines={mobileAction} />
          {/* Sem o bloco de avisos (lento ou com erro) a ação não some: fica no fim da coluna. */}
          {alertsShown ? null : mobileAction}
        </div>
      </Card>
    </div>
  );
}
