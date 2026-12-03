import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getTransactionsSummary, listTransactions } from "../../../api/transactions";
import { ChoiceChip } from "../../components/ChoiceChip.jsx";
import { FilterChip } from "../../components/FilterChip.jsx";
import { Btn } from "../../components/primitives.jsx";
import { useHasMobileChrome, useMobileSelection } from "../../layouts/mobileChrome.js";
import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { cardExportName } from "../export/invoiceExport.js";
import { filePrefixOf } from "../export/exportRequest.js";
import { ExportPanel } from "../export/ExportPanel.jsx";
import { useExportSummary } from "../export/useExportSummary.js";
import { useCategoryTagsData } from "../tags/useCategoryTagsData.js";
import { PaidEffectDialog } from "../cardDetail/actions/PaidEffectDialog.jsx";
import { useCardActions } from "../cardDetail/actions/useCardActions.js";
import { useCardTabMenu } from "../cardDetail/CardTabMenuContext.jsx";
import { cycleOf } from "../cardDetail/InvoicesTab.jsx";
import { cardTitle } from "../cards/model/cardLabels.js";
import { fmtCents, monthName, toCents } from "../cards/model/format.js";
import { requestKey, useKeyedResource } from "../cards/model/hooks/requestKey.js";
import { afterWrite } from "../cards/model/hooks/useUndoNotice.js";
import { cycleWeeks, searchScope } from "../cards/model/ledger.js";
import { ledgerMenuItems } from "../cards/model/menus.js";
import { invoiceKey as keyOf } from "../cards/model/moveInstallment.js";
import { deleteNoticeText } from "../cards/model/undo.js";
import { focusInvoice } from "../cards/model/payable.js";
import { STORAGE_KEY as LIST_PREFS_KEY, readListPrefs, writeListPrefs } from "../transactions/listPrefs.js";
import { assistantFailureMessage, assistantFromApi } from "./assistantModel.js";
import { BulkActions } from "./BulkActions.jsx";
import { CardOutflowsChart } from "./CardOutflowsChart.jsx";
import { LedgerFilterBar, KIND_LABELS, RadioMenu } from "./CardTimeScopePanel.jsx";
import { LedgerChip, LedgerFiltersSheet, LedgerMobileList, LedgerSearchField, LedgerSelectingBar, LedgerSummaryRow, LedgerSummarySheet } from "./LedgerMobileBars.jsx";
import { CardTransactionsSummary } from "./CardTransactionsSummary.jsx";
import { CardTransactionsTable } from "./CardTransactionsTable.jsx";
import { categoryColorResolver, summaryLegendRows, ledgerScope, readLedgerSearch, weeksScope, withCategory, withWeek } from "./cardTransactionsModel.js";
import { CategorizeDialog } from "./LedgerDialogs.jsx";
import { PARTIAL_DELETE_NOTICE, categorizeRows, selectionDeleteEffects, serverRefusal } from "./ledgerActions.js";
import { clearClickFilters, clickFilterCount, createFilterHistory, pushFilters, redoFilters, toggleCategory, toggleWeek, undoFilters, weekRangeLabel } from "./ledgerHistory.js";
import { filterNoticeText, filtersChipLabel, installmentOf, listSections, selectionLine, trackMoves } from "./ledgerModel.js";
import { AssistantDrawer } from "./LedgerPanels.jsx";
import { ListDisplayPanel, SORT_OPTIONS } from "./ListDisplayPanel.jsx";
import { extratoWeekBars, parcelsCents } from "./outflowsModel.js";
import { useLedgerAssistant } from "./useLedgerAssistant.js";

// Sem escolha de AGRUPAMENTO guardada o celular agrupa por dia, como a prancha (EC.08). Escolher só a densidade grava só a densidade
// (a tela Transações lê o mesmo registro; `grouped` ausente = o padrão dela).
const storedPrefsRecord = () => { try { return typeof localStorage === "undefined" ? null : JSON.parse(localStorage.getItem(LIST_PREFS_KEY) ?? "null"); } catch { return null; } };
const hasStoredListPrefs = () => storedPrefsRecord()?.grouped !== undefined;
const writeDensityOnly = (density) => { try { localStorage.setItem(LIST_PREFS_KEY, JSON.stringify({ ...(storedPrefsRecord() ?? {}), density })); } catch { /* sem armazenamento: vale só nesta tela */ } };

const PAGE_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 300;
const MAX_AUTO_PAGES = 10;

const column = { display: "flex", flexDirection: "column", gap: SPACE[16], minWidth: 0 };
const grid = { display: "grid", gridTemplateColumns: "minmax(300px, 3fr) minmax(0, 7fr)", gap: SPACE[12], alignItems: "stretch" };

/** A fatura em que se entra sem `fc_inv`: a de foco (N10) ou a mais recente que existe. */
function entryOf(invoices) {
  const focus = focusInvoice(invoices);
  const pick = focus ?? [...(invoices ?? [])].sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month))[0];
  return pick ? { year: pick.year, month: pick.month } : null;
}

/** Um pedido de resumo (`/transactions/summary` com o detalhamento); `params === null` não pede nada. */
function useSummary(organizationId, params) {
  return useKeyedResource({
    key: organizationId && params ? requestKey("ledger-summary", organizationId, JSON.stringify(params)) : null,
    load: () => getTransactionsSummary({ ...params, include_breakdown: true }),
  });
}

const totalCents = (summary, currency) => {
  const slice = (summary?.by_currency ?? []).find((row) => row.currency === currency) ?? null;
  return slice ? toCents(slice.amount) : null;
};
/** "R$ 1.638,25" (uma entrada por moeda; nunca soma moedas). Sem total conhecido: "—". */
const totalText = (summary) => {
  const rows = (summary?.by_currency ?? []).filter((row) => row?.currency && toCents(row.amount) != null);
  return rows.length === 0 ? "—" : rows.map((row) => fmtCents(toCents(row.amount), row.currency)).join(" + ");
};

const plural = (n, one, many) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`; // 1.235 (milhar com ponto)

/** Lê a URL de entrada uma vez: a prop `search` que o roteador entrega à moldura (nunca o endereço do navegador). */
function useEntry(search) {
  const ref = useRef(null);
  if (ref.current === null) ref.current = readLedgerSearch(search ?? {});
  return ref.current;
}

/**
 * A aba Extrato do cartão (§2.G, computador): resumo do recorte, saídas por semana, filtros por clique com ↶/↷, busca em todas as
 * faturas, "Exibição", lista com o grupo de parcelas e seleção com ações em lote. Escreve só pelo `CardActionsHost` (painel da
 * compra, mover, excluir) e por `deleteTransactions`/`restore` injetados nele. Toda leitura leva a organização do cartão em foco.
 */
export function CardLedgerTab({ card, organizationId, history, today, navigate, cardPublicId, archived, onNewItem, registerReload, search: urlSearch, isMobile = false, onSelectingChange: props_onSelectingChange }) {
  const actions = useCardActions();
  const entry = useEntry(urlSearch);
  const currency = card.currency;

  // ---- fatura, busca e filtros
  const [chosenInvoice, setChosenInvoice] = useState(entry.invoice);
  const selectedInvoice = chosenInvoice ?? (history.status === "ready" ? entryOf(history.invoices) : null);
  const invoice = selectedInvoice ? history.invoices.find((i) => i.year === selectedInvoice.year && i.month === selectedInvoice.month) ?? null : null;
  const invoiceId = invoice?.invoiceId ?? null;
  const [text, setText] = useState(entry.query);
  const [debounced, setDebounced] = useState(entry.query);
  useEffect(() => { const t = setTimeout(() => setDebounced(text.trim()), SEARCH_DEBOUNCE_MS); return () => clearTimeout(t); }, [text]);
  const restricted = Boolean(entry.query) && Boolean(entry.invoice) && debounced === entry.query;
  const scopeInfo = searchScope({ text: debounced, invoiceId, restrictToInvoice: restricted });
  const searching = Boolean(scopeInfo.description);
  const [kind, setKind] = useState(entry.kind);
  const [filterHistory, setFilterHistory] = useState(() => createFilterHistory({ categoryId: entry.categoryId, week: entry.week, last: entry.categoryId ? "category" : entry.week ? "week" : null }));
  const filters = filterHistory.present;
  const [prefs, setPrefs] = useState(() => { const stored = readListPrefs(); return isMobile && !hasStoredListPrefs() ? { ...stored, grouped: true } : stored; });
  const [sort, setSort] = useState("date:desc");
  const [displayOpen, setDisplayOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selected, setSelected] = useState([]);
  const [selecting, setSelecting] = useState(false); // celular: o modo Selecionar (EC.06)
  const [sheet, setSheet] = useState(null); // celular: "summary" | "filters" | "invoice"
  const invoiceChipRef = useRef(null);
  const [dialog, setDialog] = useState(null);
  const searchRef = useRef(null);
  const tableRef = useRef(null);

  // ---- catálogo de categorias (cor e id; o resumo só traz o nome)
  const catalog = useCategoryTagsData({ organizationId, enabled: Boolean(organizationId) });
  const categories = useMemo(() => (catalog.categories ?? []).map((c) => ({ id: String(c.id), label: c.labelPt, apiName: c.apiName, systemKey: c.systemKey ?? null, color: c.color })), [catalog.categories]);
  const colorOf = useMemo(() => categoryColorResolver(categories), [categories]);
  const categoryById = (id) => categories.find((c) => c.id === String(id)) ?? null;
  const categoryByName = (name) => categories.find((c) => c.label === name || c.apiName === name) ?? null;

  // ---- pedidos (D52–D55): a chave leva organização + cartão + recorte, então resposta atrasada de outro recorte nunca chega
  const scope = useMemo(() => ledgerScope({ organizationId, cardId: card.id, invoiceId, search: debounced, restrictToInvoice: restricted, kind }), [organizationId, card.id, invoiceId, debounced, restricted, kind]);
  const invoiceScoped = scope.invoice_id != null;
  const ready = invoiceScoped || searching;
  const sortOption = SORT_OPTIONS.find((o) => o.id === sort) ?? SORT_OPTIONS[0];
  const listParams = useMemo(() => ({ ...withWeek(withCategory(scope, filters.categoryId), filters.week), sort_by: sortOption.field, sort_order: sortOption.dir }), [scope, filters.categoryId, filters.week, sortOption]);
  const pages = useRef(1);
  const listKey = ready && organizationId ? requestKey("ledger-list", organizationId, card.id, JSON.stringify(listParams)) : null;
  const lastKey = useRef(listKey);
  if (lastKey.current !== listKey) { lastKey.current = listKey; pages.current = 1; }
  const list = useKeyedResource({
    key: listKey,
    load: async () => {
      let merged = null;
      for (let page = 1; page <= pages.current; page += 1) {
        const response = await listTransactions({ ...listParams, limit: PAGE_SIZE, page });
        merged = merged ? { ...response, data: [...merged.data, ...response.data] } : response;
      }
      return merged;
    },
  });
  const rows = list.status === "ready" ? list.data?.data ?? [] : [];
  const total = list.status === "ready" ? list.data?.pagination?.total ?? null : null;
  const hasMore = total != null && rows.length < total;
  // Quem saiu da lista (movida para outra fatura, excluída por fora) sai da seleção: o cabeçalho nunca diz "0 selecionados".
  useEffect(() => {
    if (list.status !== "ready") return;
    const present = new Set(rows.map((r) => r.id));
    setSelected((cur) => { const next = cur.filter((id) => present.has(id)); return next.length === cur.length ? cur : next; });
  }, [list.status, list.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMore = useCallback(() => {
    if (loadingMore) return;
    pages.current += 1;
    setLoadingMore(true);
    Promise.resolve(list.reload()).finally(() => setLoadingMore(false));
  }, [list.reload, loadingMore]);

  const pWeek = filters.week ? withWeek(scope, filters.week) : null;
  const pRecorte = filters.categoryId || filters.week ? withWeek(withCategory(scope, filters.categoryId), filters.week) : null;
  const sumAll = useSummary(organizationId, ready ? scope : null);
  const sumWeek = useSummary(organizationId, ready ? pWeek : null);
  const sumRecorte = useSummary(organizationId, ready ? pRecorte : null);
  const weeksOn = invoiceScoped;
  const sumWeeks = useSummary(organizationId, weeksOn ? weeksScope(scope) : null);
  const sumWeeksCat = useSummary(organizationId, weeksOn && filters.categoryId ? weeksScope(withCategory(scope, filters.categoryId)) : null);

  const reloadAll = useCallback(() => { list.reload(); sumAll.reload(); sumWeek.reload(); sumRecorte.reload(); sumWeeks.reload(); sumWeeksCat.reload(); }, [list.reload, sumAll.reload, sumWeek.reload, sumRecorte.reload, sumWeeks.reload, sumWeeksCat.reload]);
  useEffect(() => registerReload(reloadAll), [registerReload, reloadAll]);

  // seleção e linhas "movidas" valem para o recorte atual
  useEffect(() => { setSelected([]); }, [listKey]);
  const seen = useRef(new Map());
  const [moved, setMoved] = useState({});
  useEffect(() => { seen.current = new Map(); setMoved({}); }, [organizationId, card.id]);
  useEffect(() => {
    if (list.status !== "ready") return;
    const result = trackMoves(seen.current, rows);
    seen.current = result.seen;
    if (Object.keys(result.moved).length > 0) setMoved((prev) => ({ ...prev, ...result.moved }));
  }, [list.status, list.data]);
  // linha destacada pela URL: carrega mais páginas até achá-la (até um teto)
  const highlightId = entry.row;
  useEffect(() => {
    if (highlightId == null || list.status !== "ready" || loadingMore || !hasMore) return;
    if (rows.some((r) => String(r.id) === String(highlightId)) || pages.current >= MAX_AUTO_PAGES) return;
    loadMore();
  }, [highlightId, list.status, rows.length, hasMore, loadingMore, loadMore]);

  // ---- resumo (EX.05–EX.12)
  const fmt = (cents, cur = currency) => fmtCents(cents, cur);
  const weekLabel = filters.week ? weekRangeLabel(filters.week.from, filters.week.to) : null;
  const options = filters.last !== "week";
  const legendSource = options ? (filters.week ? sumWeek : sumAll) : (pRecorte ? sumRecorte : sumAll);
  const summaryStatus = [sumAll, legendSource, pRecorte ? sumRecorte : sumAll].some((r) => r.status === "error") ? "error" : [sumAll, legendSource, pRecorte ? sumRecorte : sumAll].every((r) => r.status === "ready") ? "ready" : "loading";
  const summaryRetry = () => { for (const r of [sumAll, sumWeek, sumRecorte]) if (r.status === "error") r.retry(); };
  const byName = (summary) => new Map((summary?.breakdown?.by_category ?? []).filter((r) => r.amount_currency === currency || r.amount_currency == null).map((r) => [r.category, toCents(r.amount)]));
  const summaryView = useMemo(() => {
    if (summaryStatus !== "ready") return { header: null, rows: [] };
    const sourceBy = byName(legendSource.data);
    const universe = options ? [...byName(sumAll.data).keys()] : [...sourceBy.keys()];
    const chosenName = filters.categoryId ? categoryById(filters.categoryId)?.label ?? null : null;
    const legend = summaryLegendRows({ universe, sourceBy, chosenName, faded: Boolean(filters.categoryId && options), colorOf, format: fmt });
    const rec = pRecorte ? sumRecorte.data : sumAll.data;
    const known = rec?.total_transactions;
    const count = known ?? 0;
    const header = pRecorte
      ? { label: filters.categoryId ? `Filtrando · ${plural(count, "lançamento", "lançamentos")}` : `Semana ${weekLabel} · ${plural(count, "lançamento", "lançamentos")}`, value: totalText(rec), of: `de ${totalText(sumAll.data)}`, count: known ?? null }
      : { label: "Total movimentado no recorte", value: totalText(sumAll.data), count: known ?? null };
    return { header, rows: legend };
  }, [summaryStatus, legendSource.data, sumAll.data, sumRecorte.data, filters, options, pRecorte, categories]);

  // ---- saídas por semana (EX.13–EX.18)
  const weeksStatus = !weeksOn ? "off" : sumWeeks.status === "error" || (filters.categoryId && sumWeeksCat.status === "error") ? "error" : sumWeeks.status === "ready" && (!filters.categoryId || sumWeeksCat.status === "ready") ? "ready" : "loading";
  const cycleRange = useMemo(() => (selectedInvoice ? cycleOf(card, selectedInvoice) : null), [card, selectedInvoice]);
  const weeksModel = useMemo(() => {
    if (weeksStatus !== "ready" || !cycleRange) return null;
    const make = (data) => cycleWeeks({ cycleStart: cycleRange.start, cycleEnd: cycleRange.end, today, byWeek: data?.breakdown?.by_week ?? [], currency });
    return extratoWeekBars({ allWeeks: make(sumWeeks.data), partWeeks: filters.categoryId ? make(sumWeeksCat.data) : null, week: filters.week, format: (c) => fmt(c) });
  }, [weeksStatus, cycleRange, sumWeeks.data, sumWeeksCat.data, filters.categoryId, filters.week, today]);
  const parcelsText = useMemo(() => {
    const cents = weeksStatus === "ready" && sumAll.status === "ready" ? parcelsCents(totalCents(sumAll.data, currency), totalCents(sumWeeks.data, currency)) : null;
    return cents ? fmt(cents) : null;
  }, [weeksStatus, sumAll.data, sumWeeks.data]);

  // ---- ações de filtro (N35): cada clique é um passo da pilha
  const step = (next) => setFilterHistory((h) => pushFilters(h, next));
  const onToggleCategory = (row) => { const c = categoryByName(row.name); if (c) step(toggleCategory(filters, c.id)); };
  const onPickWeek = (bar) => step(toggleWeek(filters, { from: bar.start, to: bar.end }));
  const onClear = () => { step(clearClickFilters()); setKind(null); };
  const pickInvoice = (inv) => { setChosenInvoice({ year: inv.year, month: inv.month }); setFilterHistory(createFilterHistory()); };

  // ---- seleção e lote
  const selectedRows = rows.filter((r) => selected.includes(r.id));
  const toggleRow = (id) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleAll = (on) => setSelected(on ? rows.map((r) => r.id) : []);
  const line = selectionLine(rows, selected, currency, fmt);
  const filtersText = [filters.categoryId ? categoryById(filters.categoryId)?.label : null, weekLabel ? `Semana ${weekLabel}` : null, kind ? KIND_LABELS[kind] : null].filter(Boolean);
  const recorteSummary = pRecorte ? sumRecorte : sumAll;
  const headerText = selected.length > 0 ? line.text : total == null ? "—" : [`${plural(total, "lançamento", "lançamentos")} · ${recorteSummary.status === "ready" ? totalText(recorteSummary.data) : "—"}`, ...filtersText].join(" · ");
  const installmentRows = selectedRows.filter((r) => installmentOf(r));

  const doDelete = async (ids, count) => {
    setDialog(null);
    actions.notices.leave("mutation-started");
    const undoOf = (trashIds) => ({ run: async () => { await actions.restore({ trashIds }); afterWrite(organizationId, actions.reload); } });
    try {
      const { trashIds } = await actions.deleteTransactions({ ids });
      setSelected([]);
      afterWrite(organizationId, actions.reload);
      // Sem lixeira (trashIds vazio) não há o que desfazer: o aviso não oferece o Desfazer.
      actions.notices.notify({ id: `delete:${card.id}:${ids.join(",")}`, text: deleteNoticeText({ count }), undo: trashIds.length > 0 ? undoOf(trashIds) : null });
    } catch (error) {
      // Falha no meio do lote: o erro traz `.trashIds` das que já foram. O aviso mostra a falha COM o Desfazer dessas, e a lista recarrega.
      const trashIds = Array.isArray(error?.trashIds) ? error.trashIds : [];
      if (trashIds.length > 0) {
        setSelected([]);
        afterWrite(organizationId, actions.reload);
        actions.notices.notify({ id: `delete-partial:${card.id}:${ids.join(",")}`, text: PARTIAL_DELETE_NOTICE, undo: undoOf(trashIds) });
      } else {
        actions.notices.notify({ id: `delete-failed:${ids.join(",")}`, text: serverRefusal(error) ?? "Não foi possível salvar", undo: null });
      }
    }
  };
  const [checkingDelete, setCheckingDelete] = useState(false);
  /** As séries das parcelas marcadas, lidas do servidor (excluir uma parcela leva a compra inteira). `null` = a leitura falhou. */
  const loadInventories = async (target) => {
    const series = new Map();
    for (const r of target) if (installmentOf(r) && r.series_id != null) series.set(String(r.series_id), r);
    try {
      const out = {};
      await Promise.all([...series].map(async ([sid, r]) => {
        const response = await listTransactions({ organization_id: organizationId, credit_card_id: card.id, description: r.description, limit: 100, page: 1, sort_by: "date", sort_order: "asc" });
        out[sid] = (response?.data ?? []).filter((x) => x.series_id != null && String(x.series_id) === sid);
      }));
      return out;
    } catch { return null; }
  };
  const askDelete = async () => {
    if (selectedRows.length === 0 || checkingDelete) return;
    const target = [...selectedRows];
    setCheckingDelete(true);
    let effects = null;
    if (history.status === "ready") {
      const inventories = target.some((r) => installmentOf(r)) ? await loadInventories(target) : {};
      const keys = (history.rows ?? []).filter((r) => r.year != null && r.month != null).map((r) => keyOf(r)).sort();
      if (inventories) effects = selectionDeleteEffects({ rows: target, inventories, history: history.invoices, window: keys[0] ?? null, cardAccountId: card.account_id ?? null, currency });
    }
    setCheckingDelete(false);
    if (Array.isArray(effects) && effects.length === 0) { doDelete(target.map((r) => r.id), target.length); return; }
    setDialog({ kind: "delete", effects: effects ?? [] });
  };
  const submitCategory = async (categoryId) => {
    const target = selectedRows.filter((r) => r.type !== "refund");
    const result = await categorizeRows({ rows: target, categoryId, organizationId });
    if (result.failed.length > 0) return `${result.failed.length} de ${target.length} não puderam ser alterados. ${result.reason || "Tente novamente."}`;
    const before = new Map();
    for (const r of target) { const id = r.tags?.categoria?.[0]?.id; if (id) before.set(id, [...(before.get(id) ?? []), r]); }
    setDialog(null); setSelected([]);
    afterWrite(organizationId, actions.reload);
    actions.notices.notify({ id: `categorize:${card.id}:${target.map((r) => r.id).join(",")}`, text: `${target.length} ${target.length === 1 ? "lançamento recategorizado" : "lançamentos recategorizados"}`,
      undo: { run: async () => { try { for (const [id, group] of before) await categorizeRows({ rows: group, categoryId: id, organizationId }); } finally { afterWrite(organizationId, actions.reload); } } } });
    return null;
  };

  // ---- Assistente (EX.04)
  const assistantParams = useMemo(() => ({ ...withWeek(withCategory(scope, filters.categoryId), filters.week), locale: "pt-BR" }), [scope, filters.categoryId, filters.week]);
  const assistant = useLedgerAssistant({ enabled: ready && Boolean(organizationId), params: assistantParams, requestKey: requestKey("ledger-assistant", organizationId, card.id, JSON.stringify(assistantParams)) });
  const insights = useMemo(() => assistantFromApi(assistant.current ? assistant.data : null), [assistant.current, assistant.data]);
  const applySuggestion = async (s) => {
    const target = rows.filter((r) => s.rowIds.includes(r.id));
    const result = await categorizeRows({ rows: target, categoryId: s.categoryTagId, organizationId });
    if (result.failed.length > 0) return `${result.failed.length} de ${target.length} não puderam ser alterados. ${result.reason || "Tente novamente."}`;
    setDialog(null); afterWrite(organizationId, actions.reload);
    return null;
  };

  // ---- Exportar (EX.03, lote) e o "⋯" (MN.02)
  const name = cardExportName(card);
  const exportParams = dialog?.kind === "export" ? { ...withWeek(withCategory(scope, filters.categoryId), filters.week) } : null;
  const exportSummary = useExportSummary(exportParams);
  const selectionIds = dialog?.kind === "export-selection" ? dialog.ids : null;
  const selectionSummary = useExportSummary(selectionIds ? { organization_id: organizationId, ids: selectionIds } : null);
  const focusFirstBox = () => tableRef.current?.querySelector('input[type="checkbox"][aria-label^="Selecionar "]:not([aria-label="Selecionar lançamentos carregados"])')?.focus();
  const sections = useMemo(() => ledgerMenuItems({ isMobile, archived }), [isMobile, archived]);
  const onMenuItem = useCallback((item) => {
    switch (item.id) {
      case "new-purchase": onNewItem?.(cardPublicId); break;
      case "select": if (isMobile) setSelecting(true); else focusFirstBox(); break;
      case "export-entries": setDialog({ kind: "export" }); break;
      case "display": setDisplayOpen(true); break;
      case "assistant": setDialog({ kind: "assistant" }); break;
      default: break;
    }
  }, [onNewItem, cardPublicId, isMobile]);
  useCardTabMenu("ledger", { sections, onSelect: onMenuItem });

  // ---- celular: Selecionar (EC.17, EC.20), folhas e aviso pós-toque (EC.16)
  const exitSelecting = () => { setSelecting(false); setSelected([]); };
  const shellDrawsSelection = useHasMobileChrome() && isMobile;
  const canMove = installmentRows.length > 0;
  useMobileSelection(shellDrawsSelection && selecting ? {
    count: selected.length,
    allowEmpty: true,
    onCancel: exitSelecting,
    onDone: exitSelecting,
    // As mesmas 4 ações do computador (EX.28), cada uma é a mesma função: diálogo de categoria, mover do host, exportar e excluir com a lixeira.
    actions: [
      { key: "categorize", size: "xl", label: "Trocar categoria", disabled: selected.length === 0, onRun: () => setDialog({ kind: "categorize" }) },
      { key: "move", size: "xl", label: "Mover para outra fatura", disabled: !canMove, onRun: () => { if (canMove) actions.openMoveInstallment({ card, rows: installmentRows }); } },
      { key: "export", size: "xl", label: "Exportar", disabled: selected.length === 0, onRun: () => setDialog({ kind: "export-selection", ids: selected }) },
      { key: "delete", size: "xl", label: selected.length > 0 ? `Excluir ${selected.length}` : "Excluir", disabled: selected.length === 0, danger: true, onRun: askDelete },
    ],
  } : null);
  // EC.17: o modo seleção esconde o segmentado das abas (quem desenha é a moldura do cartão).
  const onSelectingChange = props_onSelectingChange;
  useEffect(() => { onSelectingChange?.(isMobile && selecting); return () => onSelectingChange?.(false); }, [onSelectingChange, isMobile, selecting]);
  const afterTapFilter = (text, id) => {
    setSheet(null);
    actions.notices.notify({ id: `${id}:${Date.now()}`, text, undo: { run: async () => { setFilterHistory(undoFilters); } } });
  };
  const onSheetCategory = (row) => {
    const c = categoryByName(row.name);
    if (!c) return;
    const next = toggleCategory(filters, c.id);
    step(next);
    if (next.categoryId) afterTapFilter(filterNoticeText({ category: c.label }), "ledger-filter-category"); else setSheet(null);
  };
  const onSheetWeek = (bar) => {
    const next = toggleWeek(filters, { from: bar.start, to: bar.end });
    step(next);
    if (next.week) afterTapFilter(filterNoticeText({ weekLabel: weekRangeLabel(bar.start, bar.end) }), "ledger-filter-week"); else setSheet(null);
  };
  const recorteSummaryData = summaryStatus === "ready" ? (pRecorte ? sumRecorte.data : sumAll.data) : null;
  const clearCount = clickFilterCount(filters) + (kind ? 1 : 0);

  // ---- lista
  const grouped = prefs.grouped && sortOption.field === "date";
  const sectionsOfList = useMemo(() => listSections({ rows, singleInvoice: invoiceScoped && !searching, searching, byDay: grouped }), [rows, invoiceScoped, searching, grouped]);
  const dayKeys = (sectionsOfList.days ?? []).map((d) => d.key);
  const chips = [
    ...(filters.categoryId && categoryById(filters.categoryId) ? [{ id: "category", label: categoryById(filters.categoryId).label, color: colorOf(categoryById(filters.categoryId).label), onRemove: () => step(toggleCategory(filters, filters.categoryId)) }] : []),
    ...(filters.week ? [{ id: "week", label: `Semana ${weekLabel}`, color: null, onRemove: () => step(toggleWeek(filters, filters.week)) }] : []),
    ...(kind ? [{ id: "kind", label: KIND_LABELS[kind], color: null, onRemove: () => setKind(null) }] : []),
  ];
  const invoiceLabel = selectedInvoice ? `Fatura de ${monthName(selectedInvoice.month)}` : "Fatura";
  const openId = actions.active?.kind === "purchase" ? actions.active.args.transaction.id : null;
  const listStatus = !ready ? (history.status === "ready" ? "ready" : history.status === "error" ? "error" : "loading") : list.status;
  const openRow = (row) => actions.openPurchase({ card, transaction: row });
  const showInvoiceNote = searching && !restricted;

  const dialogs = (
    <>
      {dialog?.kind === "categorize" ? <CategorizeDialog rows={selectedRows} categories={categories} onSubmit={submitCategory} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "delete" ? <PaidEffectDialog title={`Excluir ${plural(selectedRows.length, "lançamento", "lançamentos")}?`} confirmLabel={`Excluir ${selectedRows.length}`} effects={dialog.effects} isMobile={isMobile} onConfirm={() => doDelete(selectedRows.map((r) => r.id), selectedRows.length)} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "export" ? <ExportPanel title={`${name} · Lançamentos`} filePrefix={filePrefixOf("cartao", name)} filtersText={[`Cartão: ${cardTitle(card)}`, invoiceLabel, ...filtersText]} filterParams={exportParams} count={total} summary={exportSummary.data} summaryError={exportSummary.error} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "export-selection" ? <ExportPanel title={`${name} · Lançamentos`} filePrefix={filePrefixOf("cartao", name)} filtersText={[]} filterParams={{ organization_id: organizationId }} selection={{ ids: dialog.ids, count: dialog.ids.length, summary: selectionSummary.data, error: selectionSummary.error }} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "assistant" ? <AssistantDrawer insights={insights} loading={!assistant.current} error={assistant.current && assistant.error ? assistantFailureMessage(assistant.error) : null} onRetry={assistant.retry}
        categoryLabelOf={(id) => categoryById(id)?.label} onApply={applySuggestion} onClose={() => setDialog(null)} isMobile={isMobile}
        onSelect={(ids) => { setSelected(rows.filter((r) => ids.includes(r.id)).map((r) => r.id)); setDialog(null); }} onCategorize={(ids) => { setSelected(ids); setDialog({ kind: "categorize" }); }} /> : null}
    </>
  );
  if (isMobile) {
    return (
      <div data-testid="card-ledger-tab" style={{ ...column, gap: SPACE[8] }}>
        {selecting ? (shellDrawsSelection ? null : <LedgerSelectingBar onCancel={exitSelecting} />) : (
          <>
            <LedgerSearchField value={text} onChange={setText} inputRef={searchRef} />
            <LedgerSummaryRow summary={recorteSummaryData} onOpen={() => setSheet("summary")} />
            <div role="group" aria-label="Filtros do extrato" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: SPACE[8] }}>
              <LedgerChip forwardedRef={invoiceChipRef} label={`${invoiceLabel} ▾`} haspopup="menu" expanded={sheet === "invoice"} onClick={() => setSheet(sheet === "invoice" ? null : "invoice")} />
              <LedgerChip label={filtersChipLabel(clearCount)} haspopup="dialog" onClick={() => setSheet("filters")} />
              {chips.map((c) => <FilterChip key={c.id} isMobile label={c.label} swatchColor={c.id === "category" ? c.color ?? null : undefined} onRemove={c.onRemove} />)}
              <span data-testid="select-chip-slot" style={{ marginLeft: "auto", marginRight: -(TOUCH_TARGET - CONTROL_H.xs) / 2 }}><ChoiceChip label="Selecionar" onClick={() => setSelecting(true)} /></span>
            </div>
          </>
        )}
        {sheet === "invoice" ? <RadioMenu anchorRef={invoiceChipRef} label="Fatura" value={selectedInvoice ? keyOf(selectedInvoice) : null} options={history.invoices.map((i) => ({ id: i.key, label: `${monthName(i.month)} ${i.year}`, invoice: i }))}
          onPick={(o) => { pickInvoice(o.invoice); setSheet(null); invoiceChipRef.current?.focus(); }} onClose={() => { setSheet(null); invoiceChipRef.current?.focus(); }} /> : null}
        <LedgerMobileList status={listStatus} retry={list.retry} rows={rows} total={total} cardCurrency={currency} sections={sectionsOfList} collapsedKeys={collapsed}
          selecting={selecting} selected={selected} onToggleRow={toggleRow} movedByRow={moved} showInvoice={showInvoiceNote} openId={openId} highlightId={highlightId} onOpen={openRow} onEdit={openRow} onDelete={(row) => actions.openDeletePurchase({ card, transaction: row })}
          hasMore={hasMore} loadingMore={loadingMore} onMore={loadMore} />
        {sheet === "summary" ? <LedgerSummarySheet status={summaryStatus} retry={summaryRetry} recorte={showInvoiceNote ? "Todas as faturas" : [invoiceLabel, ...filtersText].join(" · ")} total={summaryView.header?.value} count={summaryView.header?.count ?? null}
          rows={summaryView.rows} weeks={weeksModel} weeksStatus={weeksStatus} withCategory={Boolean(filters.categoryId)} onRetryWeeks={() => { sumWeeks.retry(); sumWeeksCat.retry(); }} onToggleCategory={onSheetCategory} onPickWeek={onSheetWeek} onClose={() => setSheet(null)} /> : null}
        {sheet === "filters" ? <LedgerFiltersSheet kind={kind} kinds={Object.entries(KIND_LABELS).map(([id, label]) => ({ id, label }))} clearCount={clearCount} onKind={(k) => { setKind(k); setSheet(null); }} onClear={() => { onClear(); setSheet(null); }} onClose={() => setSheet(null)} /> : null}
        <ListDisplayPanel isMobile sort={sort} density={prefs.density} grouped={grouped} canGroup={sortOption.field === "date"} open={displayOpen} onOpenChange={setDisplayOpen}
          onSort={setSort} onDensity={(density) => { setPrefs({ ...prefs, density }); writeDensityOnly(density); }} onGroup={(g) => { const next = { ...prefs, grouped: g }; setPrefs(next); writeListPrefs(next); }}
          onCollapseAll={() => setCollapsed(new Set(dayKeys))} onExpandAll={() => setCollapsed(new Set())} />
        {dialogs}
      </div>
    );
  }

  return (
    <div data-testid="card-ledger-tab" style={column}>
      <div style={{ display: "flex", alignItems: "center", gap: SPACE[8], paddingTop: SPACE[12], borderTop: `1px solid ${T.border}` }}>
        <h2 style={{ ...TYPE.sheetTitle, color: T.ink, margin: 0, flex: 1 }}>Extrato da fatura de {selectedInvoice ? monthName(selectedInvoice.month) : "—"}</h2>
        <Btn variant="secondary" size="md" onClick={() => setDialog({ kind: "export" })}>Exportar</Btn>
        <Btn variant="secondary" size="md" onClick={() => setDialog({ kind: "assistant" })}>
          Assistente{insights.alertCount > 0 ? <span style={{ ...TYPE.captionStrong, marginLeft: SPACE[8], padding: `0 ${SPACE[6]}px`, borderRadius: RADIUS.pill, background: T.amber, color: T.surface }}>{insights.alertCount}</span> : null}
        </Btn>
      </div>
      <div style={grid}>
        <CardTransactionsSummary status={summaryStatus} retry={summaryRetry} header={summaryView.header} rows={summaryView.rows} onToggleCategory={onToggleCategory} />
        {weeksOn ? <CardOutflowsChart status={weeksStatus} retry={() => { sumWeeks.retry(); sumWeeksCat.retry(); }} model={weeksModel} color={card.color} categoryColor={filters.categoryId ? colorOf(categoryById(filters.categoryId)?.label) : null}
          withCategory={Boolean(filters.categoryId)} parcelsText={parcelsText} onPickWeek={onPickWeek} /> : null}
      </div>
      <LedgerFilterBar search={text} onSearch={setText} searchRef={searchRef} invoiceLabel={invoiceLabel} invoices={history.invoices} invoiceKey={selectedInvoice ? keyOf(selectedInvoice) : null} onPickInvoice={pickInvoice} mutedInvoice={scopeInfo.chipMuted}
        kind={kind} onKind={setKind} chips={chips} clearCount={clickFilterCount(filters) + (kind ? 1 : 0)} onClear={onClear}
        canUndo={filterHistory.past.length > 0} canRedo={filterHistory.future.length > 0} onUndo={() => setFilterHistory(undoFilters)} onRedo={() => setFilterHistory(redoFilters)}
        display={<ListDisplayPanel sort={sort} density={prefs.density} grouped={grouped} canGroup={sortOption.field === "date"} open={displayOpen} onOpenChange={setDisplayOpen}
          onSort={setSort} onDensity={(density) => { const next = { ...prefs, density }; setPrefs(next); writeListPrefs(next); }} onGroup={(g) => { const next = { ...prefs, grouped: g }; setPrefs(next); writeListPrefs(next); }}
          onCollapseAll={() => setCollapsed(new Set(dayKeys))} onExpandAll={() => setCollapsed(new Set())} />} />
      <div ref={tableRef}>
        <CardTransactionsTable status={listStatus} retry={list.retry} rows={rows} total={total} cardCurrency={currency} sections={sectionsOfList} density={prefs.density} selected={selected} onToggleRow={toggleRow} onToggleAll={toggleAll}
          headerText={headerText} selectionActive={selected.length > 0}
          bulk={<BulkActions count={selected.length} canMove={installmentRows.length > 0} onCategorize={() => setDialog({ kind: "categorize" })} onMove={() => actions.openMoveInstallment({ card, rows: installmentRows })}
            onExport={() => setDialog({ kind: "export-selection", ids: selected })} onDelete={askDelete} onClear={() => setSelected([])} />}
          collapsedKeys={collapsed} onToggleDay={(key) => setCollapsed((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; })}
          movedByRow={moved} showInvoice={showInvoiceNote} openId={openId} highlightId={highlightId} onOpen={openRow} onEdit={openRow} onDelete={(row) => actions.openDeletePurchase({ card, transaction: row })}
          hasMore={hasMore} loadingMore={loadingMore} onMore={loadMore} />
      </div>
      {dialogs}
    </div>
  );
}
