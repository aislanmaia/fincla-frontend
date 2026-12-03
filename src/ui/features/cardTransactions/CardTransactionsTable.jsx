import { useEffect, useRef, useState } from "react";

import { CategoryPill } from "../../components/CategoryPill.jsx";
import { SkelBlock } from "../../components/Skeleton.jsx";
import { pickCategoryTagFromApiTransaction } from "../../data/transactionsAdapter.js";
import { formatMoneyAbs } from "../../money/formatMoney.js";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { fmtCents, monthName, plural } from "../cards/model/format.js";
import { installmentColumns } from "../cards/model/installments.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { RowCheckbox } from "../selection/BulkSelection.jsx";
import { DENSITIES } from "../transactions/listPrefs.js";
import { groupSubtotal, installmentOf, lastInstallmentLabel, rowCurrency, rowStatusText } from "./ledgerModel.js";

/**
 * EX.29: as colunas da lista, em px (22 · 58 · 140 · 124 · 62 · 96 · 92 · 156 · 92 · 86). Os três mínimos das colunas flexíveis valem
 * `min(px, %)`: a 1440 (quadro de 1155) os % passam do px e o desenho é o da prancha; a 1280 (quadro de 995) encolhem e a tabela
 * cabe sem rolar de lado.
 */
export const LEDGER_COLUMNS = "22px 58px minmax(min(140px,12%),2.2fr) minmax(min(124px,10.5%),1fr) 62px 96px 92px minmax(min(156px,14%),1fr) 92px 86px";
const TABLE_MIN_WIDTH = 1040; // tokens-ok: soma das colunas de EX.29 + gaps 10 + pad 12 (abaixo de 1280 a tabela larga rola dentro do quadro, T4)
const WIDE_QUERY = "(min-width: 1280px)";

/** ≥ 1280 a tabela se ajusta ao quadro (sem rolar de lado); abaixo disso ela guarda a largura mínima e rola dentro do quadro. */
function useFitsWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(WIDE_QUERY).matches));
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia(WIDE_QUERY);
    const sync = () => setWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return wide;
}

const shortDay = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
const asDate = (value) => {
  const d = new Date(`${String(value ?? "").slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};
export const dayText = (value) => { const d = asDate(value); return d ? shortDay.format(d).replace(" de ", " ") : "—"; };

/** Data da linha: a da COMPRA (nunca o vencimento da parcela). */
const purchaseDate = (row) => installmentOf(row)?.purchase_date ?? row.date;

// tokens-ok: EX.33 a data tem entrelinha 1.25
const DATE_LINE_HEIGHT = 1.25;
// tokens-ok: EX.29 o cabeçalho de colunas tem 30 de altura
const HEAD_HEIGHT = 30;
const gridRow = { display: "grid", gridTemplateColumns: LEDGER_COLUMNS, gap: SPACE[10], padding: `0 ${SPACE[12]}px`, alignItems: "center", minWidth: 0 };
const ROW_PAD = { confortavel: SPACE[16], padrao: SPACE[12], compacto: SPACE[8] };

function Money({ row, cardCurrency }) {
  const text = formatMoneyAbs(row.value, rowCurrency(row, cardCurrency));
  return <span style={{ ...TYPE.stateTag, color: row.type === "refund" ? T.greenDeep : T.ink, textAlign: "right", whiteSpace: "nowrap" }}>{text == null ? "—" : `${row.type === "refund" ? "+" : "−"}${text}`}</span>;
}

const quick = (tone) => ({ ...TYPE.chipLabel, height: CONTROL_H.xs, padding: `0 ${SPACE[6]}px`, borderRadius: RADIUS.option, background: tone === "red" ? T.surface : T.blueLight, color: tone === "red" ? T.red : T.blue, border: `1px solid ${tone === "red" ? T.redBorder : T.blueBorder}`, cursor: "pointer", whiteSpace: "nowrap" });

function Row({ row, cardCurrency, density, selected, onSelect, open, highlighted, movedMonth, showInvoice, onOpen, onEdit, onDelete, rowRef }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [labelFor, setLabelFor] = useState(null);
  const part = installmentOf(row);
  const cols = installmentColumns(part?.installment_number, part?.total_installments);
  const tag = pickCategoryTagFromApiTransaction(row);
  const category = tag?.custom_name || tag?.label || tag?.name || row.category || null;
  const date = purchaseDate(row);
  const d = asDate(date);
  const invoiceNote = showInvoice && row.invoice?.month ? ` · Fatura de ${monthName(row.invoice.month)}` : "";
  const active = hover || focus;
  const on = open || highlighted;
  return (
    <div ref={rowRef} role="listitem" data-testid="ledger-row" data-row-id={row.id} data-highlighted={highlighted ? "true" : undefined}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setFocus(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}
      onClick={() => onOpen(row)}
      style={{ ...gridRow, minHeight: DENSITIES[density]?.desktop ?? DENSITIES.padrao.desktop, paddingTop: ROW_PAD[density] ?? ROW_PAD.padrao, paddingBottom: ROW_PAD[density] ?? ROW_PAD.padrao, boxSizing: "border-box", borderBottom: `1px solid ${T.grayLight}`, background: on ? T.blueLight : active ? T.surfaceHov : T.surface, cursor: "pointer" }}>
      <span onClick={(e) => e.stopPropagation()}><RowCheckbox aria-label={`Selecionar ${row.description}`} checked={selected} onChange={() => onSelect(row.id)} /></span>
      <span style={{ ...TYPE.caption, color: T.inkLight, lineHeight: DATE_LINE_HEIGHT, whiteSpace: "nowrap" }}>
        <b style={{ ...TYPE.stateTag, display: "block", color: T.ink }}>{dayText(date)}</b>{d ? weekday.format(d) : ""}
      </span>
      <button type="button" aria-label={`Abrir ${row.description}`} onClick={(e) => { e.stopPropagation(); onOpen(row); }} style={{ minWidth: 0, border: "none", background: "none", padding: 0, textAlign: "left", cursor: "pointer", font: "inherit", color: T.ink }}>
        <span style={{ display: "flex", gap: SPACE[6], alignItems: "baseline", minWidth: 0 }}>
          <b style={{ ...TYPE.stateTag, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.description}</b>
          {part ? <span style={{ ...TYPE.captionStrong, ...TYPE.chipLabel, color: T.inkLight, whiteSpace: "nowrap" }}>· {part.installment_number}/{part.total_installments}</span> : null}
        </span>
        <span style={{ ...TYPE.caption, color: T.inkLight, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{part ? "Crédito parcelado" : "Crédito à vista"}{invoiceNote}</span>
      </button>
      <span style={{ minWidth: 0 }}>{category ? <CategoryPill name={category} color={tag?.color ?? null} /> : <span style={{ ...TYPE.caption, color: T.inkLight }}>—</span>}</span>
      <span style={{ ...TYPE.caption, color: T.ink }}>{cols.ratio}</span>
      <span style={{ ...TYPE.caption, color: T.inkLight }}>{cols.remaining}</span>
      <span style={{ ...TYPE.caption, color: T.inkLight }}>{lastInstallmentLabel(row)}</span>
      <span style={{ display: "flex", gap: SPACE[4], justifyContent: "flex-end", opacity: active ? 1 : 0 }} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label={`Editar ${row.description}`} onClick={() => onEdit(row)} onMouseEnter={() => setLabelFor("edit")} onMouseLeave={() => setLabelFor(null)} onFocus={() => setLabelFor("edit")} onBlur={() => setLabelFor(null)} style={quick("blue")}>✎{labelFor === "edit" ? " Editar" : ""}</button>
        <button type="button" aria-label={`Excluir ${row.description}`} onClick={() => onDelete(row)} style={quick("red")}>🗑</button>
      </span>
      <Money row={row} cardCurrency={cardCurrency} />
      <span style={{ ...TYPE.caption, color: T.inkMid }}>{rowStatusText(row, movedMonth)}</span>
    </div>
  );
}

/** EX.30: o grupo das parcelas é `captionStrong` 11/600 em `T.inkMid` (valor 11/700); EX.31: o grupo por dia é `caption` em `T.inkLight`. */
// tokens-ok: EX.30 o valor do grupo das parcelas é 11/700
const GROUP_VALUE_WEIGHT = 700;
function GroupHeader({ label, valueText, onToggle, collapsed, testId, strong = false }) {
  const content = (
    <>
      <span>{label}</span>
      <b style={{ marginLeft: "auto", color: T.ink, ...(strong ? { fontWeight: GROUP_VALUE_WEIGHT } : {}) }}>{valueText}</b>
    </>
  );
  const style = { ...(strong ? TYPE.captionStrong : TYPE.caption), display: "flex", alignItems: "center", gap: SPACE[8], width: "100%", minHeight: 32, padding: `0 ${SPACE[14]}px`, boxSizing: "border-box", background: T.bg, borderBottom: `1px solid ${T.border}`, borderTop: "none", borderLeft: "none", borderRight: "none", color: strong ? T.inkMid : T.inkLight, textAlign: "left" };
  return onToggle
    ? <button type="button" data-testid={testId} aria-expanded={!collapsed} onClick={onToggle} style={{ ...style, cursor: "pointer" }}>{content}</button>
    : <div data-testid={testId} style={style}>{content}</div>;
}

const subtotalText = (rows, cardCurrency) => {
  const sub = groupSubtotal(rows, cardCurrency);
  return sub ? fmtCents(Math.round(sub.amount * 100), sub.currency) : "—";
};

/**
 * EX.26–EX.40: o contêiner da lista do Extrato. Estados (§5): carregando = esqueleto de linhas (os filtros ficam); vazio = "Nenhum
 * lançamento neste recorte."; erro = "Não foi possível carregar os lançamentos." + "Tentar de novo".
 * `sections` = `listSections(...)`; a lista é só vista: quem escreve (excluir, mover, categoria) é a página, via `CardActionsHost`.
 */
export function CardTransactionsTable({
  status, retry, rows, total, cardCurrency, sections, density = "padrao", selected, onToggleRow, onToggleAll, headerText, selectionActive, bulk,
  collapsedKeys, onToggleDay, movedByRow, showInvoice, openId, highlightId, onOpen, onEdit, onDelete, hasMore, loadingMore, onMore,
}) {
  const wide = useFitsWide();
  const highlightRef = useRef(null);
  useEffect(() => {
    if (highlightId != null && typeof highlightRef.current?.scrollIntoView === "function") highlightRef.current.scrollIntoView({ block: "center" });
  }, [highlightId, rows.length, status]);
  const allChecked = rows.length > 0 && rows.every((row) => selected.includes(row.id));
  const renderRow = (row) => (
    <Row key={row.id} row={row} cardCurrency={cardCurrency} density={density} selected={selected.includes(row.id)} onSelect={onToggleRow} open={openId === row.id}
      highlighted={highlightId != null && String(highlightId) === String(row.id)} movedMonth={movedByRow?.[row.id] ?? null} showInvoice={showInvoice}
      onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} rowRef={highlightId != null && String(highlightId) === String(row.id) ? highlightRef : undefined} />
  );
  const body = () => {
    if (status === "error") return <div style={{ padding: SPACE[14] }}><SectionError text="Não foi possível carregar os lançamentos." onRetry={retry} /></div>;
    if (status !== "ready") return <div data-testid="ledger-skeleton" style={{ display: "flex", flexDirection: "column", gap: SPACE[8], padding: SPACE[14] }}>{[0, 1, 2, 3, 4, 5].map((i) => <SkelBlock key={i} height={40} />)}</div>;
    if (rows.length === 0) return <p style={{ ...TYPE.support, color: T.inkMid, margin: 0, padding: SPACE[14] }}>Nenhum lançamento neste recorte.</p>;
    return (
      <div role="list">
        {sections.parcels.length > 0 ? (
          <>
            <GroupHeader testId="parcels-group" strong label={`Parcelas desta fatura · ${plural(sections.parcels.length, "item", "itens")}`} valueText={subtotalText(sections.parcels, cardCurrency)} />
            {sections.parcels.map(renderRow)}
          </>
        ) : null}
        {sections.days
          ? sections.days.map((day) => {
              const collapsed = collapsedKeys.has(day.key);
              return (
                <div key={day.key}>
                  <GroupHeader testId="day-group" label={`${dayText(day.key)} · ${plural(day.rows.length, "item", "itens")}`} valueText={subtotalText(day.rows, cardCurrency)} collapsed={collapsed} onToggle={() => onToggleDay(day.key)} />
                  {collapsed ? null : day.rows.map(renderRow)}
                </div>
              );
            })
          : sections.rest.map(renderRow)}
      </div>
    );
  };
  return (
    <section aria-label="Lançamentos do cartão" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, minWidth: 0, overflowX: "auto", overflowY: "hidden" }}>
      <div style={{ minWidth: wide ? 0 : TABLE_MIN_WIDTH }}>
        <div style={{ ...TYPE.stateTag, display: "flex", alignItems: "center", flexWrap: "wrap", gap: `${SPACE[6]}px ${SPACE[10]}px`, padding: `${SPACE[12]}px ${SPACE[14]}px`, borderBottom: `1px solid ${T.border}` }}>
          <RowCheckbox aria-label="Selecionar lançamentos carregados" checked={allChecked} onChange={() => onToggleAll(!allChecked)} />
          <span data-testid="ledger-count" style={{ color: selectionActive ? T.blue : T.ink }}>{headerText}</span>
          {bulk}
        </div>
        <div aria-hidden="true" style={{ ...gridRow, ...TYPE.tableHead, height: HEAD_HEIGHT, boxSizing: "border-box", color: T.inkLight, background: T.bg, borderBottom: `1px solid ${T.border}` }}>
          <span /><span>Data</span><span>Descrição</span><span>Categoria</span><span>Parcela</span><span>Restam</span><span>Fim previsto</span><span /><span style={{ textAlign: "right" }}>Valor</span><span>Status</span>
        </div>
        {body()}
        {status === "ready" && rows.length > 0 ? (
          <div style={{ ...TYPE.caption, color: T.inkLight, display: "flex", gap: SPACE[12], alignItems: "center", padding: `${SPACE[8]}px ${SPACE[14]}px` }}>
            <span data-testid="ledger-footer-count">{total == null ? plural(rows.length, "lançamento carregado", "lançamentos carregados") : `${rows.length} de ${plural(total, "lançamento", "lançamentos")}`}</span>
            {!hasMore && total != null && rows.length >= total ? <span>Você viu todos os {total} lançamentos</span> : null}
            {hasMore ? <button type="button" disabled={loadingMore} onClick={onMore} style={{ ...TYPE.caption, border: "none", background: "none", color: T.blue, cursor: "pointer", padding: 0 }}>{loadingMore ? "Carregando…" : "Carregar mais"}</button> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
