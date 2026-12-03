import React from "react";
import { useRouter } from "@tanstack/react-router";

import { getCreditCardInvoice, getCurrentCreditCardInvoice, getOverdueInvoices } from "../../../api/creditCards";
import { Btn } from "../../components/primitives.jsx";
import { SkelText } from "../../components/Skeleton.jsx";
import { SPACE, T, TOUCH_TARGET, MOTION } from "../../tokens";
import { TYPE } from "../../typography";
import { cardAllTransactionsPath, cardCommitmentsPath, invoiceDashboardPath } from "../../routing/invoiceRoute.js";
import { FC } from "../../routing/searchContract.js";
import { CardActionsHost } from "../cardDetail/actions/CardActionsHost.jsx";
import { useCardActions } from "../cardDetail/actions/useCardActions.js";
import { useToday } from "../cardHub/useToday.js";
import { requestKey, useKeyedResource } from "../cards/model/hooks/requestKey.js";
import { useCardAlerts } from "../cards/model/hooks/useCardAlerts.js";
import { useCardInvoice } from "../cards/model/hooks/useCardInvoice.js";
import { useCardTransactions } from "../cards/model/hooks/useCardTransactions.js";
import { useCards } from "../cards/model/hooks/useCards.js";
import { useFutureCommitments } from "../cards/model/hooks/useFutureCommitments.js";
import { addMonths, localToday } from "../cards/model/format.js";
import { toInvoice } from "../cards/model/invoiceStatus.js";
import { upcomingBars } from "../cards/model/upcomingChart.js";
import { committedInstallments, focusInvoice, laterInvoices, nextDue, payBar, payableUntil } from "../cards/model/payable.js";
import { walletOrder } from "../cards/model/wallet.js";
import { AlertsPanel } from "./AlertsPanel.jsx";
import { AttentionCard } from "./AttentionCard.jsx";
import { CardShowcase } from "./CardShowcase.jsx";
import { CardsEmptyState } from "./CardsEmptyState.jsx";
import { FocusedInvoiceCard } from "./FocusedInvoiceCard.jsx";
import { HubTile, SectionError } from "./HubTile.jsx";
import { PayableSummaryCard } from "./PayableSummaryCard.jsx";
import { RecentPurchasesCard } from "./RecentPurchasesCard.jsx";
import { UpcomingInstallmentsChart, upcomingNote } from "./UpcomingInstallmentsChart.jsx";
import { WalletStack } from "./WalletStack.jsx";
import { homeArrangement, homeBandOf } from "./layout.js";

export const CARDS_FAILED = "Não foi possível carregar seus cartões.";
export const NEXT_DUE_EMPTY = "Nenhum vencimento a caminho";
export const COMMITTED_EMPTY = "Nenhuma parcela nas próximas faturas";

const same = (a, b) => a.year === b.year && a.month === b.month;

/**
 * "Fotografia" de cada cartão ativo para a carteira, o "A pagar" e os tiles (D4): fatura atual, a do mês anterior e as vencidas da
 * organização, tudo normalizado com o `today` local. Cada cartão que falha entra em `failed` (o total do "A pagar" NÃO aparece quando
 * falta algum) e as vencidas que falham derrubam todos. A chave é organização + cartões + dia: resposta de outra organização é descartada.
 */
function useWalletEntries({ organizationId, cards, today }) {
  const ids = cards.map((c) => c.id).join(",");
  const resource = useKeyedResource({
    key: organizationId && ids ? requestKey("wallet-entries", organizationId, ids, today) : null,
    load: async () => {
      const [overdueResult, ...perCard] = await Promise.allSettled([
        getOverdueInvoices(organizationId),
        ...cards.map(async (card) => {
          const currentRaw = await getCurrentCreditCardInvoice(card.id, organizationId, { emptyAsNull: true });
          const current = currentRaw ? toInvoice(currentRaw, card.currency ?? null, { today }) : null;
          const prevRef = current ? addMonths(current, -1) : null;
          const prevRaw = prevRef ? await getCreditCardInvoice(card.id, prevRef.year, prevRef.month, organizationId, { emptyAsNull: true }) : null;
          return { current, previous: prevRaw ? toInvoice(prevRaw, card.currency ?? null, { today }) : null };
        }),
      ]);
      const overdueItems = overdueResult.status === "fulfilled" ? overdueResult.value.items ?? [] : [];
      const failed = cards.filter((_, i) => overdueResult.status === "rejected" || perCard[i].status === "rejected").map((c) => ({ id: c.id, name: c.description || c.brand || "Cartão" }));
      const entries = cards.map((card, i) => {
        const got = perCard[i].status === "fulfilled" ? perCard[i].value : { current: null, previous: null };
        const overdue = overdueItems.filter((x) => String(x.credit_card_id) === String(card.id)).map((x) => toInvoice(x, card.currency ?? null, { today }));
        const unpaid = [...overdue];
        for (const inv of [got.previous, got.current]) if (inv && inv.status !== "paid" && !unpaid.some((u) => same(u, inv))) unpaid.push(inv);
        return { card, focus: focusInvoice(unpaid), open: got.current && got.current.status === "open" ? got.current : null, overdue, unpaid };
      });
      return { entries, failed };
    },
  });
  return { ...resource, entries: resource.data?.entries ?? [], failed: resource.data?.failed ?? [] };
}

/** Largura do conteúdo: o `ResizeObserver` quando existe; no jsdom a largura da janela. A função largura → faixa é pura (`homeBandOf`). */
function useContentWidth(ref) {
  const [width, setWidth] = React.useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  React.useEffect(() => {
    const el = ref.current;
    const measure = () => setWidth((el && el.clientWidth) || window.innerWidth);
    measure();
    const ro = typeof ResizeObserver === "function" && el ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [ref]);
  return width;
}

/** Navegação e `?card=`: pelo roteador quando existe (na tela real sempre); sem ele (testes isolados) o `navigate` da prop. */
function useHomeNavigation(navigateProp) {
  const router = useRouter({ warn: false });
  const go = React.useCallback((to, search) => {
    if (navigateProp) navigateProp({ to, search });
    else router?.navigate({ to, ...(search ? { search } : {}) });
  }, [navigateProp, router]);
  const urlCard = router?.state?.location?.search?.[FC.HUB_CARD] ?? null;
  const setCardParam = React.useCallback((publicId) => {
    if (navigateProp || !router) return;
    router.navigate({ to: "/cards", search: (prev) => ({ ...prev, [FC.HUB_CARD]: publicId }), replace: true });
  }, [navigateProp, router]);
  return { go, urlCard, setCardParam };
}

function CardHomeScreen({ organizationId, isMobile, canReconcile, today, navigate, reloadRef, urlCardProp }) {
  const actions = useCardActions();
  const nav = useHomeNavigation(navigate);
  const urlCard = urlCardProp ?? nav.urlCard;
  const rootRef = React.useRef(null);
  const width = useContentWidth(rootRef);
  const band = isMobile ? "mobile" : homeBandOf(width);

  const cardsRes = useCards({ organizationId, includeArchived: true });
  const summary = cardsRes.summary;
  const active = cardsRes.active;
  const walletRes = useWalletEntries({ organizationId, cards: active, today });
  const alertsRes = useCardAlerts({ organizationId, cards: active, today });

  const ordered = React.useMemo(() => (walletRes.status === "ready" ? walletOrder(walletRes.entries.map((e) => ({ ...e })), { urlCard }) : []), [walletRes.status, walletRes.entries, urlCard]);
  const [frontId, setFrontId] = React.useState(null);
  const [detailId, setDetailId] = React.useState(null);
  const [moving, setMoving] = React.useState(false);
  const [showcase, setShowcase] = React.useState(false);
  const [alertsOpen, setAlertsOpen] = React.useState(false);

  // A carteira nasce com o cartão da N40 na frente; se o cartão da frente sai (outra organização, arquivado), recomeça.
  const orderKey = ordered.map((e) => e.card.id).join(",");
  React.useEffect(() => {
    if (ordered.length === 0) { setFrontId(null); setDetailId(null); return; }
    if (!ordered.some((e) => e.card.id === frontId)) { setFrontId(ordered[0].card.id); setDetailId(ordered[0].card.id); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);

  const stable = React.useMemo(() => [...ordered].sort((a, b) => active.findIndex((c) => c.id === a.card.id) - active.findIndex((c) => c.id === b.card.id)), [ordered, active]);
  const entry = ordered.find((e) => e.card.id === detailId) ?? null;
  const card = entry?.card ?? null;

  const focus = entry?.focus ?? null;
  const invoiceRes = useCardInvoice({ organizationId, card, year: focus?.year ?? null, month: focus?.month ?? null, includeMetrics: true, today, enabled: Boolean(card && focus) });
  const futureRes = useFutureCommitments({ organizationId, card, months: 24, includeInventory: true, includeRemaining: false, enabled: Boolean(card) });
  const lastPurchases = summary?.lastPurchases ?? 4;
  const txRes = useCardTransactions({ organizationId, card, limit: lastPurchases, includeSummary: false, enabled: Boolean(card) });

  React.useEffect(() => {
    reloadRef.current = [walletRes.reload, alertsRes.reload, invoiceRes.reload, futureRes.reload, txRes.list.reload, cardsRes.reload].filter(Boolean);
  });

  const colorOf = React.useCallback((cardId) => active.find((c) => c.id === cardId)?.color ?? null, [active]);
  const publicId = (c) => c.public_id ?? c.id;

  // --- Estados da tela inteira (§5) ---
  const rootStyle = { display: "flex", flexDirection: "column", gap: band === "mobile" ? SPACE[8] : SPACE[20], padding: band === "mobile" ? "12px 16px 24px" : "24px 32px 24px", boxSizing: "border-box", minWidth: 0 };
  const title = band === "mobile"
    ? <h1 style={{ ...TYPE.largeTitle, margin: 0, color: T.ink }}>Cartões</h1>
    : (
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: SPACE[16] }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: "-0.02em", color: T.ink }}>Cartões</h1> {/* tokens-ok: PageTitle só sans 30/800 (TI.01) */}
        <Btn variant="secondary" size="lg" onClick={() => nav.go("/cards", { [FC.MODAL]: "new-card" })}>+ Adicionar cartão</Btn>
      </div>
    );

  if (cardsRes.status === "error") {
    return <div ref={rootRef} data-testid="card-home-page" data-band={band} style={rootStyle}>{title}<SectionError message={CARDS_FAILED} onRetry={cardsRes.retry} /></div>;
  }
  if (cardsRes.status === "ready" && active.length === 0) {
    return <div ref={rootRef} data-testid="card-home-page" data-band={band} style={rootStyle}>{title}<CardsEmptyState isMobile={band === "mobile"} archivedLabel={summary?.archivedLabel ?? null} onAdd={() => nav.go("/cards", { [FC.MODAL]: "new-card" })} /></div>;
  }
  const loadingAll = cardsRes.status !== "ready" || walletRes.status === "loading" || walletRes.status === "idle";

  // --- Dados dos blocos ---
  const walletReady = walletRes.status === "ready";
  const anyFailed = walletRes.status === "error" || (walletReady && walletRes.failed.length > 0);
  const payInputs = walletReady ? walletRes.entries : [];
  const payable = walletReady && !anyFailed ? payableUntil(payInputs) : null;
  const payState = loadingAll ? "loading" : anyFailed ? "error" : "ready";
  const bars = payable ? payBar(payable) : [];
  const later = payable ? laterInvoices(payInputs, payable) : { lines: [], extra: null };
  const next = walletReady ? nextDue(payInputs, today) : null;
  const committed = walletReady ? committedInstallments(active.map((c) => ({ card: c, futureInstallments: c.future_installments })) ) : null;

  const pickCard = (id) => {
    const target = ordered.find((e) => e.card.id === id);
    if (!target) return;
    setFrontId(id);
    nav.setCardParam(publicId(target.card));
  };

  const openStatement = (c) => nav.go(cardAllTransactionsPath(publicId(c)));
  const openCommitments = (c) => nav.go(cardCommitmentsPath(publicId(c)));
  const openInvoice = (c, inv) => nav.go(invoiceDashboardPath(publicId(c), inv.year, inv.month));

  const payableCard = <PayableSummaryCard state={payState} payable={payable} bars={bars} later={later} failedNames={walletRes.failed.map((f) => f.name)} onPickCard={pickCard} onRetry={walletRes.retry} />;
  const tilesNode = (
    <div style={{ display: "grid", gridTemplateRows: "1fr 1fr", gap: SPACE[14], minWidth: 0 }}>
      <HubTile label="Próximo vencimento" state={loadingAll ? "loading" : anyFailed ? "error" : next?.status === "none" ? "empty" : "ready"} emptyText={NEXT_DUE_EMPTY} errorMessage="—" value={next?.status === "ok" ? next.text.split(" R$")[0] : null} sub={next?.status === "ok" ? next.text.slice(next.text.indexOf("R$")) : null} onPress={() => { const t = payable?.items?.[0]; if (t) pickCard(t.cardId); }} onRetry={walletRes.retry} />
      <HubTile label="Comprometido em parcelas" state={loadingAll ? "loading" : committed ? "ready" : "empty"} emptyText={COMMITTED_EMPTY} value={committed?.totalText} sub={committed?.until ? `até ${committed.text.split(" até ")[1]} · ver parcelas` : "ver parcelas"} onPress={() => card && openCommitments(card)} />
    </div>
  );
  const attentionNode = <AttentionCard status={alertsRes.status === "ready" ? "ready" : alertsRes.status === "error" ? "error" : "loading"} alerts={alertsRes.alerts} partial={alertsRes.partial} isMobile={band === "mobile"} colorOf={colorOf} onOpen={() => setAlertsOpen(true)} onRetry={alertsRes.retry} />;

  const focusedView = invoiceRes.status === "ready" ? { invoice: invoiceRes.invoice, raw: invoiceRes.raw, lastReconciliation: invoiceRes.lastReconciliation } : null;
  const focusedState = !card ? "loading" : !focus ? "ready" : invoiceRes.status === "error" ? "error" : invoiceRes.status === "ready" ? "ready" : "loading";
  const focusedNode = card ? (
    <FocusedInvoiceCard
      state={focusedState} card={card} view={focus ? focusedView : { invoice: null, raw: null, lastReconciliation: undefined }} today={today} isMobile={band === "mobile"} canReconcile={canReconcile}
      onMarkPaid={(c, inv) => actions.openMarkPaid({ card: c, invoice: inv })} onReconcile={(c, inv) => actions.openReconcile({ card: c, invoice: inv })}
      onSeeStatement={openStatement} onLaunch={() => {}} onViewInvoice={openInvoice} onSettings={() => {}} onEditLimit={() => {}} onAnalysis={openInvoice}
      onRetry={invoiceRes.retry}
    />
  ) : null;

  const chart = futureRes.status === "ready" ? upcomingBars(futureRes.byInvoice, { currency: card?.currency ?? null, lastInvoice: card?.future_installments?.last_invoice ?? null }) : null;
  const lastBar = chart?.bars?.[chart.bars.length - 1] ?? null;
  const upcomingNode = card ? (
    <UpcomingInstallmentsChart
      state={futureRes.status === "error" ? "error" : futureRes.status === "ready" ? "ready" : "loading"} chart={chart} color={card.color}
      note={chart && !chart.empty ? upcomingNote(futureRes.byInvoice, lastBar ? { year: lastBar.year, month: lastBar.month } : null) : null}
      isMobile={band === "mobile"} onSeeInstallments={() => openCommitments(card)} onSeeMore={() => openCommitments(card)} onRetry={futureRes.retry}
    />
  ) : null;

  const recentLayout = band === "mobile" ? "mobile" : band === "two-bands" ? "one-line" : "two-floors";
  const recentNode = card ? (
    <RecentPurchasesCard
      state={txRes.list.status === "error" ? "error" : txRes.list.status === "ready" ? "ready" : "loading"} rows={txRes.list.rows} limit={lastPurchases} cardCurrency={card.currency} layout={recentLayout}
      onOpenPurchase={(row) => actions.openPurchase({ card, transaction: row })} onSeeStatement={() => openStatement(card)} onRetry={txRes.list.retry}
    />
  ) : null;

  const walletNode = (
    <div data-block="wallet" style={{ display: "flex", flexDirection: "column", gap: SPACE[16], minWidth: 0 }}>
      {loadingAll || stable.length === 0 ? <SkelText sample="Carteira" style={{ ...TYPE.rowMeta }} /> : (
        <WalletStack entries={stable} frontId={frontId} today={today} isMobile={band === "mobile"} onPick={pickCard} onSettled={(id) => setDetailId(id)} onPhase={(p) => setMoving(p === "moving")} onOpenShowcase={() => setShowcase(true)} />
      )}
      {summary?.seeAllLabel ? <Btn variant="secondary" size="lg" onClick={() => setShowcase(true)}>{summary.seeAllLabel}</Btn> : null}
      {summary?.addAnotherLabel ? <Btn variant="secondary" size="lg" onClick={() => nav.go("/cards", { [FC.MODAL]: "new-card" })} style={{ borderColor: T.borderHov }}>{summary.addAnotherLabel}</Btn> : null}
      {summary?.archivedLabel ? <button type="button" style={{ ...TYPE.rowText, minHeight: TOUCH_TARGET, textAlign: "left", padding: 0, border: "none", background: "transparent", color: T.inkLight, cursor: "pointer" }}>{summary.archivedLabel}</button> : null}
    </div>
  );

  const nodes = { payable: payableCard, tiles: tilesNode, attention: attentionNode, wallet: walletNode, focused: focusedNode, upcoming: upcomingNode, recent: recentNode };
  const dim = { opacity: moving ? 0 : 1, transition: moving ? `opacity ${MOTION.duration.d120}ms linear` : `opacity ${MOTION.duration.d180}ms ${MOTION.ease.easeOut}` };
  const dependent = new Set(["focused", "upcoming", "recent"]);
  const cell = (id) => <div key={id} data-slot-block={id} style={{ minWidth: 0, display: "flex", flexDirection: "column", flex: dependent.has(id) && id === "recent" ? 1 : undefined, ...(dependent.has(id) ? dim : null) }}>{nodes[id]}</div>;

  const arrangement = homeArrangement(band);
  const body = arrangement.rows.map((row, i) => {
    if (row.kind === "grid") return <div key={i} style={{ display: "grid", gridTemplateColumns: row.template, gap: row.gap, alignItems: "stretch" }}>{row.cells.map(cell)}</div>;
    if (row.kind === "stack") return <div key={i} style={{ display: "flex", flexDirection: "column", gap: row.gap }}>{row.cells.map(cell)}</div>;
    return (
      <div key={i} style={{ display: "flex", gap: row.gap, alignItems: "stretch" }}>
        {row.columns.map((col, j) => <div key={j} style={{ display: "flex", flexDirection: "column", gap: SPACE[16], minWidth: 0, ...(col.width ? { flex: `0 0 ${col.width}px` } : { flex: `${col.flex} 1 0` }) }}>{col.blocks.map(cell)}</div>)}
      </div>
    );
  });

  const alertAction = (alert, label) => {
    const c = active.find((x) => x.id === alert.cardId);
    const e = ordered.find((x) => x.card.id === alert.cardId);
    if (!c || !e) return;
    if (label === "Marcar como paga") {
      const inv = alert.kind === "overdue" ? e.overdue.find((o) => `overdue:${c.id}:${o.year}-${String(o.month).padStart(2, "0")}` === alert.id) : e.focus;
      if (inv) { setAlertsOpen(false); actions.openMarkPaid({ card: c, invoice: inv }); }
    } else if (label === "Ver fatura") {
      const inv = e.focus ?? e.open;
      setAlertsOpen(false);
      if (inv) openInvoice(c, inv);
    }
  };

  return (
    <div ref={rootRef} data-testid="card-home-page" data-band={band} data-front={frontId ?? ""} style={rootStyle}>
      {title}
      {body}
      {showcase ? <CardShowcase entries={stable} today={today} onClose={() => setShowcase(false)} onChoose={(id) => window.setTimeout(() => pickCard(id), 170)} /> : null}
      {alertsOpen ? <AlertsPanel alerts={alertsRes.alerts} month={Number(today.slice(5, 7))} isMobile={band === "mobile"} colorOf={colorOf} onAction={alertAction} onClose={() => setAlertsOpen(false)} /> : null}
    </div>
  );
}

/**
 * Tela inicial de Cartões (`/cards`, `?card={public_id}`; FE-T03 computador e telas largas, FE-T04 celular). Monta o `CardActionsHost` (as
 * janelas e o painel da compra vêm do P-T1) e a tela dentro dele. Recebe o que `App` entrega às telas do cartão.
 */
export function CardHomePage({ organizationId, isMobile = false, onReconcileInvoice = null, onNewRefund, navigate = null, urlCard = null }) {
  const todayDate = useToday();
  const today = localToday(todayDate);
  const reloadRef = React.useRef([]);
  const reload = React.useMemo(() => [() => reloadRef.current.forEach((fn) => fn())], []);
  return (
    <CardActionsHost organizationId={organizationId} isMobile={isMobile} canReconcile={Boolean(onReconcileInvoice)} reload={reload} onNewRefund={onNewRefund} today={today}>
      <CardHomeScreen organizationId={organizationId} isMobile={isMobile} canReconcile={Boolean(onReconcileInvoice)} today={today} navigate={navigate} reloadRef={reloadRef} urlCardProp={urlCard} />
    </CardActionsHost>
  );
}
