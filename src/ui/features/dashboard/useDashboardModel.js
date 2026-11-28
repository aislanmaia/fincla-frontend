import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { T } from "../../tokens";
import { fmtAbs as fmtAbsIn, fmtCount, fmtSgn as fmtSgnIn } from "../../formatters.js";
import { sumByCurrency } from "../consultant/consultantCurrency.js";
import { UNKNOWN_MONEY, useBaseCurrencyMoney } from "../../money/useBaseCurrencyMoney.js";
import { getMoodActions, MOODS, moodGreeting, moodInsightBody, calcMood } from "../moodV4";
import { useDashboardData } from "./useDashboardData.js";
import { linearProjection, periodYardstick } from "./periodYardstick.js";
import { pickCommittedExpenseForDashboard } from "./dashboardRecurringKpi.js";
import { toAmount, toFiniteNumber } from "../../../api/money";
import { getRecurringProjection } from "../../../api/recurringSeries";
import { useReservedSummary } from "../goals/useReservedSummary.js";
import { useAccountsData } from "../accounts/useAccountsData.js";
import { useOverviewSignals } from "./useOverviewSignals.js";
import {
  balanceTone,
  balancesByCurrency,
  greetingFor,
  hasNegativeBalance,
  monthName,
  overviewVerdict,
  periodRhythm,
  pickStatement,
} from "./overviewRules.js";
import { rhythmTone } from "./overviewThresholds.js";
import { reserveView } from "../goals/goalReserve.js";
import {
  formatDashboardKpiPeriodPhrase,
  formatDashboardRangeBadge,
  parseLocalYmd,
  rangeForDashboardPreset,
  toIsoLocalDate,
} from "./dashboardDateRange.js";
import { getDashboardPeriodBootstrap, writeDashboardPeriodToStorage } from "./dashboardPeriodStorage.js";

/** Os dois "saldos" da tela respondem perguntas diferentes; o tooltip é o que
 *  impede o usuário de ler um pelo outro. */
export const DISPONIVEL_TOOLTIP =
  "O saldo das suas contas menos o que está reservado nas suas metas. É quanto você " +
  "pode gastar sem mexer no dinheiro que guardou para elas. O saldo de cada conta " +
  "continua igual ao do banco.";

export const SALDO_EM_CONTA_TOOLTIP =
  "Dinheiro que você tem hoje, somando suas contas. Conta só o que já foi pago " +
  "de fato — compromissos a pagar ainda não entram aqui. Diferente do 'Saldo do " +
  "período', que é só receitas menos despesas do ciclo escolhido.";

/**
 * Todo o estado derivado da Visão Geral (período, humor, régua, composição, KPIs).
 * As seções em `features/dashboard/*Section.jsx` só LEEM este modelo e desenham.
 */
export function useDashboardModel({ organizationId = null, declaredMonthlyIncome = null, transactionsRefreshToken = 0 }) {
  const apiDataEnabled = Boolean(organizationId);
  /**
   * Todo valor desta tela é um agregado que a API já devolve na moeda BASE da
   * organização — então é nela que ele se escreve, e não em real chapado (#310).
   * Enquanto a moeda não chega, travessão: "R$" num valor em dólar é o número certo
   * com a unidade errada.
   */
  const money = useBaseCurrencyMoney(organizationId, { live: apiDataEnabled });
  const { fmtAbs, fmtSgn, fmtK } = money;
  /**
   * Uma LINHA (lançamento, débito, categoria) se escreve na moeda dela; só sem
   * moeda declarada cai na base. Um gasto de US$ 50 na lista não é "R$ 50,00".
   * `null` no valor = não sabemos (ex.: sem cotação) → travessão, nunca zero.
   */
  const fmtRowAbs = (v, currency) =>
    v == null ? UNKNOWN_MONEY : currency ? fmtAbsIn(v, currency) : fmtAbs(v);
  const fmtRowSgn = (v, currency) => (currency ? fmtSgnIn(v, currency) : fmtSgn(v));

  /** Primeira pintura já alinhada ao localStorage (evita useEffect gravar "este mês" antes da hidratação). */
  const periodBootstrapRef = useRef(null);
  if (periodBootstrapRef.current === null) {
    periodBootstrapRef.current = getDashboardPeriodBootstrap(organizationId);
  }
  const b0 = periodBootstrapRef.current;
  const [periodPreset, setPeriodPreset] = useState(b0.periodPreset);
  const [customStart, setCustomStart] = useState(b0.customStart);
  const [customEnd, setCustomEnd] = useState(b0.customEnd);

  /** Evita gravar no mesmo ciclo em que hidratamos do localStorage (e evita write redundante). */
  const periodPersistFingerprintRef = useRef("");

  useLayoutEffect(() => {
    if (!organizationId) {
      periodPersistFingerprintRef.current = "";
      return;
    }
    const row = getDashboardPeriodBootstrap(organizationId);
    periodPersistFingerprintRef.current = JSON.stringify({
      org: organizationId,
      p: row.periodPreset,
      s: row.customStart,
      e: row.customEnd,
    });
    setPeriodPreset(row.periodPreset);
    setCustomStart(row.customStart);
    setCustomEnd(row.customEnd);
  }, [organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    const fp = JSON.stringify({
      org: organizationId,
      p: periodPreset,
      s: customStart,
      e: customEnd,
    });
    if (fp === periodPersistFingerprintRef.current) return;
    periodPersistFingerprintRef.current = fp;
    writeDashboardPeriodToStorage(organizationId, {
      presetId: periodPreset,
      customStart,
      customEnd,
    });
  }, [organizationId, periodPreset, customStart, customEnd]);

  const appliedRange = useMemo(() => {
    if (periodPreset === "personalizado") {
      let s = customStart;
      let e = customEnd;
      if (s > e) {
        const t = s;
        s = e;
        e = t;
      }
      return { start: s, end: e };
    }
    return rangeForDashboardPreset(periodPreset, new Date());
  }, [periodPreset, customStart, customEnd]);

  const onCustomDatesChange = useCallback(({ start, end }) => {
    setCustomStart(start);
    setCustomEnd(end);
  }, []);

  const dashboardData = useDashboardData({
    organizationId,
    enabled: apiDataEnabled,
    dateStart: appliedRange.start,
    dateEnd: appliedRange.end,
    refreshKey: transactionsRefreshToken,
  });
  // O que está reservado nas metas sai do que dá para gastar (Owner, 2026-11-05).
  const reservedSummary = useReservedSummary({ organizationId, enabled: apiDataEnabled, refreshKey: transactionsRefreshToken });
  const reserve = useMemo(
    () => reserveView(dashboardData.balanceSummary, reservedSummary?.summary, reservedSummary?.includedAccountIds),
    [dashboardData.balanceSummary, reservedSummary],
  );
  const recentTransactions = dashboardData.transactions;
  const categoryData = dashboardData.categories;
  const hasComparison = categoryData.some((c) => typeof c.avg === "number" && c.avg > 0);
  const rhythmData = dashboardData.rhythmChart;
  const upcomingDebits = dashboardData.upcomingDebits;
  /**
   * Total dos próximos débitos, somado com guarda explícita.
   *
   * A versão anterior era `reduce((s, d) => s + d.value, 0)` direto no JSX. Com
   * `value` chegando como string do backend (`Decimal` → `"120.00"`), a soma
   * CONCATENAVA: `0 + "120.00"` → `"0120.00"`, o item seguinte virava
   * `"0120.00310.00"`, e `fmtAbs` devolvia NaN na tela. Os itens da lista
   * continuavam certos, porque `Math.abs("120.00")` funciona por coerção — só o
   * total denunciava (#88).
   *
   * A conversão de verdade acontece na fronteira da API (`src/api/money.ts`).
   * `toAmount` aqui é segunda linha de defesa — e é o MESMO `toAmount` da fronteira,
   * de propósito: uma regra de coerção só. Hand-rollar `Number(x) || 0` criava duas
   * regras para o mesmo conceito, que divergem em casos como `true`.
   *
   * Vale registrar a assimetria: `toFiniteNumber` devolve `null` para nunca inventar
   * zero, e aqui o zero volta. É deliberado — num SOMATÓRIO, ausência que vira NaN
   * apaga o total inteiro, enquanto ausência que vira zero erra só a própria parcela.
   * O contrário do que vale num saldo, onde zero é afirmação e ausência não é.
   *
   * Total por moeda (`sumByCurrency`): um débito de US$ 20 e outro de R$ 100 não
   * somam "R$ 120,00". Débito sem moeda declarada conta como a base — então "BRL"
   * e "sem moeda" caem na MESMA pilha. A base sai primeiro. `null` (base ainda
   * não conhecida e há débito sem moeda) → travessão.
   */
  const baseCode = money.currency ?? null;
  const upcomingDebitsTotals = useMemo(() => {
    const totals = sumByCurrency(upcomingDebits, (d) => toAmount(d?.value), (d) => d?.currency ?? baseCode);
    if (!totals) return null;
    return totals.sort((a, b) => (a.currency === baseCode ? -1 : b.currency === baseCode ? 1 : 0));
  }, [upcomingDebits, baseCode]);
  const {
    dim,
    today: calendarDay,
    showTodayMarker,
    refLabel,
    progressSuffix,
  } = dashboardData.rhythmMeta;

  const summary = dashboardData.summary;
  const inc = summary?.total_income ?? 0;
  // total_expenses do backend é bruto; net = bruto - refunds.
  const expGross = summary?.total_expenses ?? 0;
  const refundsTotal = summary?.total_refunds ?? 0;
  const exp = Math.max(0, expGross - refundsTotal); // exibimos despesa líquida no KPI principal
  const bal = summary?.balance ?? 0;
  const txCount = summary?.total_transactions;
  const apiFailedNoSummary = Boolean(
    dashboardData.error && !dashboardData.summary && !dashboardData.isLoading,
  );
  const isPeriodWithoutActivity = Boolean(
    summary &&
      inc === 0 &&
      exp === 0 &&
      (txCount === undefined || txCount === 0),
  );
  const showNeutralLiveHero = apiFailedNoSummary || isPeriodWithoutActivity;
  const refetch = dashboardData.refetch;
  // Régua do período — a MESMA que desenha a projeção do gráfico. Ver
  // periodYardstick: no período corrente, antes de o salário cair, a base é a
  // renda declarada e não uma receita que ainda não chegou.
  // "Contém hoje" pelo relógio do gráfico: antes do período não há marcador,
  // depois dele o rótulo vira "Fim".
  const periodContainsToday = showTodayMarker && refLabel === "Hoje";
  const yardstickInput = {
    income: summary?.total_income,
    // Durante um carregamento o resumo e o `rhythmMeta` ainda são do período (ou da
    // organização) anterior, enquanto o intervalo e a renda declarada já são os
    // novos — misturá-los aplicaria a renda de uma org/período aos totais de outro.
    declaredMonthlyIncome: dashboardData.isLoading ? null : declaredMonthlyIncome,
    rangeStartYmd: appliedRange.start,
    rangeEndYmd: appliedRange.end,
    periodContainsToday,
  };
  // `null` segue `null`: sem os totais (multi-moeda sem cotação) a renda
  // declarada não entra — ausência não pode virar "Sereno".
  const yardstick = periodYardstick({
    ...yardstickInput,
    expenses: summary?.total_expenses == null ? null : exp,
  });
  const envelope = yardstick.envelope;
  const measuresAgainstDeclared = yardstick.basis === "declared";

  /**
   * Projeção de recorrências futuras (após hoje) no período do dashboard.
   * Carregada em paralelo aos dados do dashboard; representa "compromissos
   * fechados" que ainda não viraram transação real (materialização lazy).
   */
  /**
   * Três estados, não dois:
   *   `undefined` = carregando (primeiro paint e toda troca de período)
   *   `null`      = indisponível (endpoint fora do ar, sem org, mocks ligados)
   *   `[]`/itens  = sabemos, e pode não haver nenhuma
   *
   * Dois KPIs exibem esses valores. Mostrar R$ 0,00 durante a falha afirmaria "você
   * não tem nada comprometido" — a informação oposta. E colapsar carregando em `null`
   * afirma "Projeção indisponível" sobre um endpoint que está respondendo: o usuário
   * lê uma falha que não aconteceu, a cada troca de período.
   */
  const [recurringProjection, setRecurringProjection] = useState(undefined);
  const projectionKeyRef = useRef(null);
  useEffect(() => {
    if (!apiDataEnabled || !organizationId || !appliedRange.start || !appliedRange.end) {
      projectionKeyRef.current = null;
      setRecurringProjection(null);
      return undefined;
    }
    let cancelled = false;
    const key = `${organizationId}|${appliedRange.start}|${appliedRange.end}`;
    // Mesma org e mesmo período = recarga depois de uma transação salva (#264): os
    // itens atuais continuam na tela até os novos chegarem, e uma falha nessa
    // recarga não troca números conhecidos por "indisponível".
    const isRefresh = projectionKeyRef.current === key;
    // Período (ou org) novo: sem isto, os itens do período ANTERIOR ficariam na
    // tela até a nova resposta chegar — dois KPIs exibiriam números de outro intervalo.
    if (!isRefresh) setRecurringProjection(undefined);
    getRecurringProjection(organizationId, appliedRange.start, appliedRange.end)
      .then((res) => {
        if (cancelled) return;
        projectionKeyRef.current = key;
        setRecurringProjection(res.items || []);
      })
      .catch(() => { if (!cancelled && !isRefresh) setRecurringProjection(null); });
    return () => { cancelled = true; };
  // `transactionsRefreshToken`: uma recorrência criada/editada muda o que ainda vai cair (#264).
  }, [apiDataEnabled, organizationId, appliedRange.start, appliedRange.end, transactionsRefreshToken]);

  /** Mapa dia-do-período (1..dim) → soma de projeções de despesa naquele dia. */
  const projectedExpenseByDay = useMemo(() => {
    const map = new Map();
    if (!appliedRange.start || !recurringProjection?.length) return map;
    const baseMs = new Date(`${appliedRange.start}T00:00:00`).getTime();
    if (!Number.isFinite(baseMs)) return map;
    const ONE_DAY = 86400000;
    for (const item of recurringProjection) {
      if (item.type !== "expense") continue;
      const occMs = new Date(`${item.date}T00:00:00`).getTime();
      if (!Number.isFinite(occMs)) continue;
      const dia = Math.floor((occMs - baseMs) / ONE_DAY) + 1;
      if (dia < 1 || dia > dim) continue;
      map.set(dia, (map.get(dia) || 0) + Number(item.value));
    }
    return map;
  }, [recurringProjection, appliedRange.start, dim]);

  /**
   * Quando a régua é a renda declarada, o hook (que não a conhece) desenhou a
   * projeção até `max(receita, despesa)` — a linha contradiria o selo. Só nesse
   * caso ela é refeita aqui, com a fórmula do hook e com a despesa BRUTA, que é a
   * mesma escala da linha "real" que o hook desenhou. Fora disso, o gráfico é o
   * do hook, intocado.
   */
  const chartEnvelope = measuresAgainstDeclared
    ? periodYardstick({ ...yardstickInput, expenses: summary?.total_expenses }).envelope
    : null;
  const rhythmSafe = useMemo(() => {
    const base = rhythmData.length > 0
      ? chartEnvelope === null
        ? rhythmData
        : rhythmData.map((point, i) => ({
            ...point,
            proj: linearProjection(chartEnvelope, rhythmData.length, i),
          }))
      : (() => {
          const d = Math.max(dim, 1);
          const env = Math.max(envelope, 1);
          return Array.from({ length: d }, (_, i) => ({
            dia: i + 1,
            proj: Math.round((env / d) * (i + 1)),
            real: null,
            dayLabel: `${i + 1}`,
          }));
        })();
    if (projectedExpenseByDay.size === 0) return base;
    const todayReal = base.find((p) => p.dia === calendarDay)?.real ?? 0;
    let acc = todayReal;
    return base.map((point) => {
      if (point.dia < calendarDay) return { ...point, committed: null };
      if (point.dia === calendarDay) return { ...point, committed: todayReal };
      acc += projectedExpenseByDay.get(point.dia) || 0;
      // realAtToday: contexto p/ tooltip de dias futuros (a linha "Real" para em hoje;
      // esse campo deixa o usuário ver quanto já foi gasto até agora, sem poluir o gráfico).
      return { ...point, committed: acc, realAtToday: todayReal };
    });
  }, [rhythmData, chartEnvelope, dim, envelope, projectedExpenseByDay, calendarDay]);
  const day = calendarDay;
  const timePct = Math.round((day / Math.max(dim, 1)) * 100);
  const spendPct =
    envelope > 0 ? Math.min(250, (exp / envelope) * 100) : 0;
  // Fonte única do "está à frente?": a saudação, o conselho do insight e o número
  // "R$ X à frente/acima" saem todos daqui. Recalcular em cada lugar reabre a
  // contradição da #67 numa faixa estreita — `timePct` é arredondado e um ratio
  // cru não é, e 37 combinações de (dia, dias-no-período) caem nessa fresta.
  const aheadOfPace = spendPct <= timePct;
  const freePctMood =
    measuresAgainstDeclared
      ? Math.min(100, Math.max(0, ((yardstick.base - exp) / yardstick.base) * 100))
      : inc > 0
      ? Math.min(100, Math.max(0, (bal / inc) * 100))
      : bal >= 0
        ? 55
        : 5;

  const moodKey = useMemo(
    () => calcMood(day, spendPct, freePctMood, dim),
    [day, spendPct, freePctMood, dim],
  );
  const mood = MOODS[moodKey];
  // A saudação depende do ritmo, não só da faixa: dentro de `watchful`, ratio <= 1
  // é gasto ABAIXO do esperado e não pode ser anunciado como aceleração (#67).
  const moodGreetingText = moodGreeting(moodKey, aheadOfPace);
  const moodActions = getMoodActions(moodKey);
  const kpiPeriodPhrase = useMemo(
    () =>
      formatDashboardKpiPeriodPhrase(
        appliedRange.start,
        appliedRange.end,
        "pt-BR",
      ),
    [appliedRange.start, appliedRange.end],
  );
  const periodBadge = useMemo(
    () => formatDashboardRangeBadge(appliedRange.start, appliedRange.end),
    [appliedRange.start, appliedRange.end],
  );

  const pool = Math.max(inc, exp, Math.abs(bal), 1);
  const usedAmt = exp;
  /** Comprometido recorrente no período do datepicker (`recurring_in_period`) ou fallback mensal. */
  const committed = pickCommittedExpenseForDashboard(
    dashboardData.summary,
    dashboardData.recurringSummary,
  );
  /**
   * Recorrências que ainda VÃO cair no período, por tipo.
   *
   * Diferente de `committed` acima: aquele é `recurring_in_period.total_expense`,
   * que o backend descreve como projeção do intervalo INTEIRO ("valor × ocorrências
   * esperadas no calendário", não soma de linhas em `transactions`). Ou seja, ele
   * inclui recorrências que já caíram e portanto já estão dentro de `exp`.
   * `getRecurringProjection` devolve só o que ainda não virou transação.
   */
  const projectedToCome = useMemo(() => {
    if (!Array.isArray(recurringProjection)) {
      return {
        expense: 0,
        income: 0,
        known: false,
        loading: recurringProjection === undefined,
      };
    }
    let expense = 0;
    let income = 0;
    for (const item of recurringProjection) {
      const value = Number(item.value) || 0;
      if (item.type === "expense") expense += value;
      else if (item.type === "income") income += value;
    }
    return { expense, income, known: true, loading: false };
  }, [recurringProjection]);

  const balance = bal;
  /**
   * Composição do período — uma PARTIÇÃO das receitas, não uma soma de grandezas
   * soltas.
   *
   * A versão anterior desenhava `Gasto + Comprometido + Sobra` e imprimia o total.
   * Mas `Sobra` é `receitas − Gasto` por definição, então aquele total era sempre
   * `receitas + Comprometido` — 19.685,42 + 4.127,64 = 23.813,06 numa org medida em
   * produção, um número que não representava nada. Pior: o `Comprometido` cobria o
   * mês inteiro, então parte dele já estava dentro do `Gasto` e o resto dentro da
   * `Sobra` — contado duas vezes e desenhado como terceira fatia. Todas as larguras
   * saíam comprimidas pelo mesmo fator.
   *
   * Agora as três fatias somam exatamente as receitas, e sobra um número que a tela
   * não tinha: o que resta DEPOIS das recorrências que ainda vão vencer.
   */
  const committedToCome = projectedToCome.expense;
  /**
   * O clamp existe só para a GEOMETRIA da barra: uma fatia não pode ser maior que a
   * sobra que ela ocupa. Usar o valor limitado no KPI faria o card relatar um
   * compromisso que não é o compromisso — com sobra R$ 100 e recorrências R$ 3.000
   * ele leria "R$ 100,00", e com resultado negativo leria "nenhuma recorrência a
   * vencer" tendo uma lista cheia. Exatamente o falso-negativo que o `null ≠ []`
   * acima existe para impedir.
   */

  /**
   * A barra só é partição das receitas enquanto sobra dinheiro. Com resultado
   * negativo não existe "sobra", as três fatias colapsam em `Gasto` e o total passa
   * a ser a despesa — então o cabeçalho não pode continuar dizendo "receitas".
   */
  /**
   * Período inteiramente no passado. `getRecurringProjection` só devolve ocorrências
   * DEPOIS de hoje, então num mês fechado ela é sempre vazia — e dois KPIs passariam
   * a dizer "nenhuma recorrência a vencer" para um mês que já acabou, onde "a vencer"
   * não quer dizer nada. Nesse caso vale o comprometido DO período (`recurring_in_period`).
   */
  const periodEnded = useMemo(() => {
    const e = parseLocalYmd(appliedRange.end);
    if (!e) return false;
    const now = new Date();
    return (
      new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime() <
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    );
  }, [appliedRange.end]);

  /**
   * Sobra REAL depois dos compromissos — pode ser negativa, e precisa poder.
   *
   * Com sobra R$ 100 e recorrências R$ 3.000 o número é −R$ 2.900, e é essa a
   * informação que importa. Qualquer clamp aqui vira "R$ 0,00" e esconde o que o
   * usuário precisa ver.
   */
  const freeAfterCommitments = bal - committedToCome;

  /**
   * A barra só é PARTIÇÃO das receitas quando de fato particiona: resultado não
   * negativo E compromissos que cabem dentro da sobra. Fora disso não existe fatia
   * de sobra, e insistir na moldura obrigaria a clampar um número — foi assim que
   * legenda e KPI passaram a imprimir valores diferentes sob o mesmo rótulo, com a
   * legenda deixando de somar o total anunciado ao lado.
   */
  const barIsIncomeSplit =
    bal >= 0 && (!projectedToCome.known || committedToCome <= bal);
  const barTotal = Math.max(
    barIsIncomeSplit ? inc : usedAmt + committedToCome,
    1,
  );

  /**
   * Fatias da barra. Sem a projeção (endpoint fora do ar, mocks, sem org) a fatia do
   * meio simplesmente não existe e o rótulo da última volta a ser "Sobra do período":
   * prometer "depois das recorrências" sem saber quais são seria afirmar o que não
   * foi verificado. `mood.bar` some do meio junto com a fatia.
   *
   * "Livre" continua fora de cogitação como rótulo — a #68 tirou esse nome porque
   * sugeria dinheiro disponível para gastar, e este número é competência, não caixa.
   * O dinheiro que dá para gastar agora é o headline "Saldo em conta".
   */
  const compositionSlices = useMemo(() => {
    const slices = [
      { label: "Gasto", color: T.inkFaint, value: fmtAbs(usedAmt), opacity: 1 },
    ];
    // Num período encerrado não existe "a vencer": a projeção é vazia por construção
    // e o comprometido do período já está inteiro dentro do `Gasto`. Desenhá-lo como
    // fatia própria seria a contagem dupla que esta barra existe para eliminar.
    if (projectedToCome.known && !periodEnded) {
      slices.push({
        label: "Comprometido a vencer",
        color: mood.bar,
        // O valor é o ÍNTEGRO, não o clampado: a largura da fatia é geometria (não
        // pode passar da sobra que ocupa), mas o número tem de bater com o KPI que
        // leva o mesmo rótulo dois blocos abaixo.
        value: fmtAbs(committedToCome),
        opacity: 0.5,
      });
    }
    if (barIsIncomeSplit) {
      slices.push({
        label: projectedToCome.known && !periodEnded
          ? "Sobra depois das recorrências"
          : "Sobra do período",
        color: mood.bar,
        value: fmtAbs(freeAfterCommitments),
        opacity: 1,
      });
    }
    return slices;
  }, [
    usedAmt,
    committedToCome,
    freeAfterCommitments,
    barIsIncomeSplit,
    mood.bar,
    projectedToCome.known,
    periodEnded,
    fmtAbs,
  ]);

  const daysLeftInRange = useMemo(() => {
    const e = parseLocalYmd(appliedRange.end);
    if (!e) return 1;
    const now = new Date();
    const tMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const eMs = new Date(
      e.getFullYear(),
      e.getMonth(),
      e.getDate(),
    ).getTime();
    if (eMs < tMs) return 1;
    return Math.max(1, Math.floor((eMs - tMs) / 86400000) + 1);
  }, [appliedRange.end]);
  /**
   * Quanto dá para gastar por dia — limitado pelo CAIXA, não só pelo ciclo.
   *
   * Antes era `bal / diasRestantes`, e `bal` é receitas − despesas do período: uma
   * grandeza de competência. Numa org medida em produção isso rendia "mantenha
   * R$ 625/dia pelos próximos 16 dias" — R$ 10.000 — com R$ 315,57 na conta, porque
   * o caixa já tinha ido no pagamento da fatura. O conselho não era conservador
   * demais nem otimista demais: era impossível de seguir.
   *
   * O teto real é o dinheiro que existe hoje, mais o que ainda entra, menos o que
   * já está comprometido. `total_available` ausente (endpoint fora do ar) NÃO vira
   * zero — sem saber o caixa, cair no comportamento antigo é melhor que inventar
   * um teto.
   */

  const dailyBudget = useMemo(() => {
    // Medindo contra a renda declarada, o que ainda cabe no ciclo é o que falta
    // dela — com `bal` (receita zero − despesa) o "Sereno" diria "R$ 0,00/dia".
    // O caixa continua limitando logo abaixo.
    const byCycle = measuresAgainstDeclared
      ? Math.max(0, yardstick.base - exp)
      : Math.max(0, bal);
    // Com reserva nas metas, o caixa que vale para o conselho é o DISPONÍVEL: o
    // dinheiro prometido a uma meta não entra no "pode gastar por dia".
    const cash = reserve ? reserve.free : dashboardData.balanceSummary?.total_available;
    if (typeof cash !== "number") {
      return { value: Math.round(byCycle / daysLeftInRange), noCash: false };
    }
    // Sem a projeção, entradas e compromissos futuros são DESCONHECIDOS — somá-los
    // como zero produziria o teto otimista que este cálculo existe para eliminar.
    // O caixa sozinho continua sendo um fato e um limite superior legítimo: o que
    // falta só pode baixá-lo.
    const byCash = projectedToCome.known
      ? Math.max(0, cash + projectedToCome.income - projectedToCome.expense)
      : Math.max(0, cash);
    return {
      value: Math.round(Math.min(byCycle, byCash) / daysLeftInRange),
      // `noCash` é sobre o CAIXA, não sobre o teto. Amarrar a frase a
      // `dailyBudget <= 0` fazia qualquer período de resultado negativo dizer "sem
      // caixa disponível" — inclusive com R$ 50.000 na conta, e inclusive com o
      // endpoint de saldo fora do ar, contradizendo as três notas desta página que
      // dizem que `total_available` ausente não vira zero.
      noCash: byCash <= 0,
    };
  }, [bal, daysLeftInRange, dashboardData.balanceSummary, reserve, projectedToCome, measuresAgainstDeclared, yardstick.base, exp]);

  /**
   * Saldo em conta no HEADLINE (opção D).
   *
   * Deixou de ser o quarto KPI e virou o número principal: a pergunta que traz o
   * usuário para a Visão Geral é "quanto eu tenho", e a resposta estava em corpo 20
   * enquanto o resultado do período ocupava 3,3rem. `total_available` ausente NÃO
   * vira zero — zero é um saldo legítimo e a diferença importa aqui mais que em
   * qualquer outro lugar da tela.
   */
  /** Onde a lista por conta expande no desktop (abaixo da linha saldo/resultado). */
  const [balancesSlot, setBalancesSlot] = useState(null);
  const accountHeadline = useMemo(() => {
    const summaryBalance = dashboardData.balanceSummary;
    const total = summaryBalance?.total_available;
    // O controle das contas vem do componente (`AccountBalancesNote`); aqui só o
    // prefixo e a contagem do resumo — que inclui as contas fora do total, por isso
    // o rótulo "em N contas" só é afirmado depois da leitura por conta.
    const accountCount = summaryBalance?.account_count ?? 0;
    if (reserve) {
      return {
        available: true,
        label: "Disponível para gastar",
        tooltip: DISPONIVEL_TOOLTIP,
        negative: reserve.free < 0,
        value: reserve.free < 0 ? fmtSgn(reserve.free) : fmtAbs(reserve.free),
        notePrefix: `de ${reserve.total < 0 ? fmtSgn(reserve.total) : fmtAbs(reserve.total)} no total · `,
        accountCount,
      };
    }
    if (typeof total !== "number") {
      // Sem total (ex.: moedas sem cotação) o saldo POR CONTA continua alcançável:
      // é justamente onde o "por moeda" aparece.
      return summaryBalance && accountCount > 0
        ? { available: false, value: "—", notePrefix: "total indisponível agora · ", accountCount }
        : { available: false, value: "—", notePrefix: "Dados indisponíveis", accountCount: 0 };
    }
    return {
      available: true,
      negative: total < 0,
      value: total < 0 ? fmtSgn(total) : fmtAbs(total),
      notePrefix: total < 0 ? "conta negativa · " : "dinheiro disponível hoje · ",
      accountCount,
    };
  }, [dashboardData.balanceSummary, reserve, fmtAbs, fmtSgn]);

  const { Icon: MoodIcon, InsightIcon } = mood;
  /**
   * Despesa que o ritmo linear preveria para hoje.
   *
   * O card mostrava a DIFERENÇA ("R$ 544 à frente") em corpo 26 — uma grandeza que
   * não está em conta nenhuma, não é orçamento e não é economia. Pior: o mesmo
   * número aparecia três vezes na tela com três nomes diferentes ("vs ritmo",
   * "à frente / do ritmo esperado ✓", "à frente do ritmo"), como se fossem três
   * medidas. Mostrar as duas quantias deixa a diferença evidente sozinha, ancorada
   * em valores que existem, e o nome único fica com o card de Ritmo.
   */
  const expectedByNow = Math.round((yardstick.base * timePct) / 100);
  /**
   * Percentual da RECEITA gasta — dividido por `inc`, não pelo `envelope`.
   *
   * `envelope` é `max(base, exp)`, então quem gasta mais do que recebe teria o
   * numerador travado em 100%: com receita 1.000 e despesa 2.000 o chip diria
   * "100% da receita gasta" (verdade: 200%). Justo o caso mais grave seria o que a
   * tela leria mais errado. Passar de 100 aqui é informação, não bug.
   *
   * Sem receita e sem régua declarada a fração não existe e o chip não aparece.
   */
  // Medindo contra a renda declarada, o chip diz isso: "1.576% da receita gasta"
  // (um Pix de R$ 10 contra R$ 157 de gasto) ao lado de "Sereno" seria a
  // contradição que a régua única existe para evitar.
  const spentOfIncomePct = measuresAgainstDeclared
    ? Math.round((exp / yardstick.base) * 100)
    : inc > 0 ? Math.round((exp / inc) * 100) : null;


  /**
   * Sem caixa não há conselho de quanto gastar por dia.
   *
   * Com `total_available <= 0` — conta zerada, conta negativa, ou caixa preso numa
   * fatura aberta, que é condição documentada aqui — o teto dá zero, e a frase da
   * faixa `serene` fica "você pode gastar até R$ 0,00/dia com folga" logo abaixo de
   * "Suas finanças respiram bem hoje". Trocar o valor por outro seria voltar a
   * recomendar dinheiro que não existe; o que não dá é fingir que há folga.
   */
  const insightBody =
    dailyBudget.noCash
      ? "Sem caixa disponível hoje — o que der para gastar depende do que ainda entrar no período."
      : moodInsightBody(moodKey, {
          aheadOfPace,
                dailyBudgetLabel: fmtAbs(dailyBudget.value),
          daysLeft: daysLeftInRange,
          periodPhrase: kpiPeriodPhrase,
        });


  const kpiItems = useMemo(() => {
    if (apiFailedNoSummary) {
      return [
        { key: "inc", label: `Receitas · ${kpiPeriodPhrase}`, value: "—", delta: "Dados indisponíveis", up: null, emptyCta: false },
        { key: "exp", label: `Despesas · ${kpiPeriodPhrase}`, value: "—", delta: "Dados indisponíveis", up: null, emptyCta: false },
        { key: "cmt", label: "Comprometido a vencer", value: "—", delta: "Dados indisponíveis", up: null, emptyCta: false },
        { key: "left", label: "Sobra depois das recorrências", value: "—", delta: "Dados indisponíveis", up: null, emptyCta: false },
      ];
    }
    if (isPeriodWithoutActivity) {
      const n = txCount ?? 0;
      return [
        { key: "inc", label: `Receitas · ${kpiPeriodPhrase}`, value: fmtAbs(0), delta: `${fmtCount(n)} lançamentos no período`, up: null, emptyCta: true },
        { key: "exp", label: `Despesas · ${kpiPeriodPhrase}`, value: fmtAbs(0), delta: "registre para acompanhar o ritmo", up: null, emptyCta: true },
        // Uma org que configurou recorrências mas ainda não lançou nada cai aqui com
        // total_income e total_expenses zerados — e a projeção pode estar cheia. Não
        // dá para afirmar "nenhuma recorrência" só porque não houve transação.
        {
          key: "cmt",
          label: "Comprometido a vencer",
          value: projectedToCome.known ? fmtAbs(committedToCome) : "—",
          delta: projectedToCome.known
            ? (committedToCome > 0 ? "recorrências até o fim do período" : "nenhuma recorrência a vencer")
            : projectedToCome.loading
              ? "Carregando recorrências…"
              : "Projeção indisponível",
          up: null,
          emptyCta: true,
        },
        { key: "left", label: "Sobra do período", value: fmtAbs(0), delta: "sem movimento ainda", up: null, emptyCta: true },
      ];
    }
    const s = dashboardData.summary;
    if (!s) {
      return [
        { key: "inc", label: `Receitas · ${kpiPeriodPhrase}`, value: UNKNOWN_MONEY, delta: "Carregando resumo…", up: null, emptyCta: false },
        { key: "exp", label: `Despesas · ${kpiPeriodPhrase}`, value: UNKNOWN_MONEY, delta: "Carregando resumo…", up: null, emptyCta: false },
        { key: "cmt", label: "Comprometido a vencer", value: UNKNOWN_MONEY, delta: "Carregando resumo…", up: null, emptyCta: false },
        { key: "left", label: "Sobra depois das recorrências", value: UNKNOWN_MONEY, delta: "Carregando resumo…", up: null, emptyCta: false },
      ];
    }
    return [
      {
        key: "inc",
        label: `Receitas · ${kpiPeriodPhrase}`,
        value: fmtAbs(s?.total_income ?? 0),
        delta: `${fmtCount(s?.total_transactions ?? 0)} lançamentos no período`,
        up: s ? s.total_income > 0 : null,
        emptyCta: false,
      },
      {
        key: "exp",
        label: `Despesas · ${kpiPeriodPhrase}`,
        // Despesa líquida (bruto - estornos). Quando há estornos, sub-linha mostra o abate.
        value: fmtAbs(Math.max(0, (s?.total_expenses ?? 0) - (s?.total_refunds ?? 0))),
        delta: s && (s.total_refunds ?? 0) > 0
          ? `↳ ${fmtAbs(s.total_refunds)} em estornos abatidos`
          : (s ? (s.balance >= 0 ? "saldo positivo" : "saldo pressionado") : "aguardando resumo do período"),
        up: s ? spendPct <= timePct : null,
        emptyCta: false,
      },
      // "Saldo do período" e "Saldo em conta" saíram daqui: os dois subiram para o
      // headline (opção D). Repeti-los em corpo 20 logo abaixo seria dizer o mesmo
      // número duas vezes na mesma dobra da tela.
      {
        key: "cmt",
        label: periodEnded ? "Comprometido no período" : "Comprometido a vencer",
        value: periodEnded
          ? (committed === null ? "—" : fmtAbs(committed))
          : projectedToCome.known
            ? fmtAbs(committedToCome)
            : "—",
        delta: periodEnded
          ? (committed === null
              ? "sem total: mais de uma moeda"
              : "recorrências projetadas no período")
          : projectedToCome.known
            ? (committedToCome > 0 ? "recorrências até o fim do período" : "nenhuma recorrência a vencer")
            : projectedToCome.loading
              ? "Carregando recorrências…"
              : "Projeção indisponível",
        up: null,
        emptyCta: false,
      },
      {
        key: "left",
        label: periodEnded
          ? "Saldo do período"
          : projectedToCome.known
            ? "Sobra depois das recorrências"
            : "Sobra do período",
        value: periodEnded
          ? ((s?.balance ?? 0) < 0 ? fmtSgn(s.balance) : fmtAbs(s?.balance ?? 0))
          : projectedToCome.known
            ? (freeAfterCommitments < 0 ? fmtSgn(freeAfterCommitments) : fmtAbs(freeAfterCommitments))
            : fmtAbs(Math.max(0, bal)),
        delta: periodEnded
          ? (s && s.balance >= 0 ? "resultado acumulado" : "resultado negativo")
          : projectedToCome.known
            ? "do que já entrou, menos o que ainda vence"
            : projectedToCome.loading
              ? "Carregando recorrências…"
              : "sem a projeção das recorrências",
        // Sem seta no período aberto. Esta sobra sai só das receitas JÁ recebidas —
        // é partição do que entrou — enquanto o valor/dia do Insight conta também as
        // entradas previstas. Uma seta vermelha aqui contradiz o conselho ali com um
        // sinal visual, e as duas contas estão certas: respondem perguntas diferentes.
        up: periodEnded ? (s ? s.balance >= 0 : null) : null,
        // O texto ficou órfão quando a chave "bal" saiu: ele explicava justamente
        // este número, que no período encerrado volta a se chamar "Saldo do período".
        tooltip: periodEnded
          ? "Saldo deste ciclo apenas: receitas menos despesas dentro do período escolhido. Não inclui saldo de meses anteriores — o Fincla trata cada período como um ciclo fechado, para incentivar a revisão regular das suas finanças."
          : undefined,
        emptyCta: false,
      },
    ];
  }, [
    apiFailedNoSummary,
    isPeriodWithoutActivity,
    kpiPeriodPhrase,
    dashboardData.summary,
    committedToCome,
    committed,
    freeAfterCommitments,
    bal,
    periodEnded,
    projectedToCome.known,
    spendPct,
    timePct,
    txCount,
    fmtAbs,
    fmtSgn,
  ]);

  // ── Card principal e frase do topo (#369) ─────────────────────────────────────────────
  // "Hoje" é a data LOCAL. Tudo abaixo é regra pura (`overviewRules.js`); aqui só se liga
  // cada entrada ao dado que a tela já carrega.
  const now = new Date();
  const todayYmd = toIsoLocalDate(now);
  const signals = useOverviewSignals({
    organizationId,
    enabled: apiDataEnabled,
    today: todayYmd,
    refreshKey: transactionsRefreshToken,
  });
  const accountsData = useAccountsData({
    organizationId,
    enabled: apiDataEnabled,
    refreshKey: transactionsRefreshToken,
  });

  /**
   * Saldo total = soma das contas que entram no total (sem cartões), POR MOEDA — duas moedas
   * nunca viram uma soma. A lista por conta é a fonte; se ela não chegar, o total do resumo
   * (`getBalanceSummary`, na moeda base) segura o número principal.
   */
  const accountBalances = useMemo(() => {
    const loaded = accountsData.hasLoaded && (accountsData.accounts || []).length > 0;
    if (loaded) {
      const included = accountsData.accounts.filter((a) => a.include_in_total);
      return {
        list: balancesByCurrency(included),
        count: included.length,
        rows: included.map((a) => ({
          id: a.account_id ?? a.id,
          name: a.name,
          institution: a.institution || null,
          currency: a.currency,
          balance: a.balance,
        })),
      };
    }
    const total = dashboardData.balanceSummary?.total_available;
    if (typeof total === "number" && baseCode) {
      return {
        list: [{ currency: baseCode, amount: total }],
        count: dashboardData.balanceSummary?.account_count ?? 0,
        rows: [],
      };
    }
    return { list: null, count: dashboardData.balanceSummary?.account_count ?? 0, rows: [] };
  }, [accountsData.hasLoaded, accountsData.accounts, dashboardData.balanceSummary, baseCode]);
  const balanceNegative = hasNegativeBalance(accountBalances.list);

  const monthlyIncome = toFiniteNumber(declaredMonthlyIncome);
  const totalsKnown =
    Boolean(summary) && summary.total_income != null && summary.total_expenses != null;
  const periodStartDate = parseLocalYmd(appliedRange.start);
  const periodEndDate = parseLocalYmd(appliedRange.end);
  const periodHasToday = appliedRange.start <= todayYmd && todayYmd <= appliedRange.end;
  const periodInOneMonth = Boolean(
    periodStartDate &&
      periodEndDate &&
      periodStartDate.getFullYear() === periodEndDate.getFullYear() &&
      periodStartDate.getMonth() === periodEndDate.getMonth(),
  );
  // Durante um carregamento o resumo ainda é do período anterior: não se mede o ritmo com ele.
  const spentKnown = totalsKnown ? exp : null;
  const pace = dashboardData.isLoading
    ? null
    : periodRhythm({
        spent: spentKnown,
        monthlyIncome,
        rangeStart: appliedRange.start,
        rangeEnd: appliedRange.end,
        today: now,
      });
  // Tom do ritmo sobre a renda MENSAL do perfil (a do recorte, se parcial) — nunca sobre o envelope.
  const paceTone = pace ? rhythmTone(spentKnown, pace.expected, pace.periodIncome) : null;
  const statementMonth = monthName((periodHasToday ? now : periodStartDate ?? now).getMonth());
  const wholeMoney = (v) => fmtAbs(Math.round(Math.abs(v))).replace(/[,.]00$/, "");
  const statement = pickStatement({
    fmt: { money: (v, currency) => fmtRowAbs(v, currency), whole: wholeMoney },
    monthName: statementMonth,
    noActivity: isPeriodWithoutActivity,
    balances: accountBalances.list,
    periodIncome: totalsKnown ? inc : null,
    // Os sinais de hoje (receita, fatura, orçamento) valem em qualquer período; o "até hoje"
    // do ritmo só tem sentido quando o período contém hoje (o resumo do mês encerrado é da #381).
    incomeToday: signals.incomeToday,
    pace: periodHasToday ? pace : null,
    dueInvoice: signals.dueInvoice,
    budgetAlert: signals.budgetAlert,
  });
  const verdict = overviewVerdict({ statement, balanceNegative, totalsKnown });
  const tone = balanceTone({ balanceNegative, verdict });
  const greeting = greetingFor(now);

  const showEmptyState =
    !organizationId ||
    (!dashboardData.isLoading &&
      !dashboardData.error &&
      !dashboardData.hasRealData);

  return {
    organizationId, transactionsRefreshToken,
    apiDataEnabled, money, fmtAbs, fmtSgn, fmtK, fmtRowAbs, fmtRowSgn,
    periodPreset, setPeriodPreset, customStart, customEnd, onCustomDatesChange, appliedRange,
    dashboardData, reserve, recentTransactions, categoryData, hasComparison,
    upcomingDebits, upcomingDebitsTotals, baseCode,
    dim, calendarDay, showTodayMarker, refLabel, progressSuffix,
    summary, inc, exp, bal, txCount, apiFailedNoSummary, isPeriodWithoutActivity,
    showNeutralLiveHero, refetch, envelope, measuresAgainstDeclared,
    projectedExpenseByDay, rhythmSafe, day, timePct, spendPct,
    mood, moodGreetingText, moodActions, periodBadge, kpiPeriodPhrase,
    committedToCome, usedAmt, barIsIncomeSplit, barTotal, compositionSlices,
    accountHeadline, balancesSlot, setBalancesSlot, MoodIcon, InsightIcon,
    expectedByNow, spentOfIncomePct, insightBody, kpiItems, balance, showEmptyState,
    // #369
    now, todayYmd, greeting, signals, accountBalances, balanceNegative, monthlyIncome, totalsKnown,
    periodHasToday, periodInOneMonth, pace, paceTone, statement, verdict, tone, statementMonth,
  };
}
