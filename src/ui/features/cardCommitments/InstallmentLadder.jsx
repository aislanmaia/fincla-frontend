import { useMemo, useRef, useState } from "react";

import { AnchoredMenu } from "../../components/AnchoredMenu.jsx";
import { MenuItem } from "../../components/MenuSection.jsx";
import { ListRow as PhoneRow, RowGroup } from "../../components/RowGroup.jsx";
import { CategoryPill } from "../../components/CategoryPill.jsx";
import { SegmentedControl } from "../../components/SegmentedControl.jsx";
import { Btn } from "../../components/primitives.jsx";
import { BAR_H, CARD_PAD, CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET, colorTone } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { Skel, Strong } from "./CommitmentsCard.jsx";
import { RowMenu } from "./RecurringChargesTable.jsx";
import { compareInvoice, fmtCents, monthShort, shortMonthYear, toCents } from "../cards/model/format.js";
import { installmentLabel, lastInstallmentInvoice, purchaseRemainingCents } from "../cards/model/installments.js";

const keyOf = (inv) => `${inv.year}-${inv.month}`;
const seriesKey = (i) => String(i.series_id ?? `tx-${i.transaction_id}`);
const plain = (cents, currency) => fmtCents(cents, currency).replace(/^[^\d-]*/, "");

/** A compra no formato que o painel, o mover e o excluir (CardActionsHost) esperam. */
export function purchaseOf(item, invoice) {
  return {
    id: item.transaction_id, series_id: item.series_id ?? null, description: item.description, type: "expense", date: item.purchase_date ?? null, invoice,
    value: item.original_total ?? item.amount, original_total: item.original_total ?? null,
    installment_info: [{ installment_number: item.installment_number, total_installments: item.total_installments, amount: item.amount, due_date: item.due_date ?? null, purchase_date: item.purchase_date ?? null }],
    tags: item.category_id ? { categoria: [{ id: item.category_id, name: item.category_name, label: item.category_name, color: item.category_color ?? null }] } : {},
  };
}

/**
 * Pure (D72, N1–N3): as compras parceladas do cartão a partir da aberta, uma por série. `remainingCents` = N2 (null se o saldo não
 * está completo), `lastInvoice` = N3 (a última entrada da série em `by_invoice`).
 */
export function installmentSeries({ byInvoice, remainingBalance }) {
  if (!Array.isArray(byInvoice)) return [];
  const entries = byInvoice.filter((e) => e?.invoice).sort((a, b) => compareInvoice(a.invoice, b.invoice));
  const open = entries.findIndex((e) => e.status === "open");
  const seen = new Map();
  for (const entry of entries.slice(Math.max(open, 0))) {
    for (const item of entry.installments ?? []) {
      if (Number(item.total_installments) < 2 || seen.has(seriesKey(item))) continue;
      seen.set(seriesKey(item), { item, invoice: entry.invoice });
    }
  }
  return [...seen.entries()].map(([key, { item, invoice }]) => {
    const n = Number(item.installment_number);
    const total = Number(item.total_installments);
    const label = installmentLabel(n, total);
    return {
      key, seriesId: item.series_id ?? null, description: item.description, categoryName: item.category_name || "Sem categoria", categoryColor: item.category_color || null,
      purchaseDate: item.purchase_date ?? null, n, total, amountCents: toCents(item.amount), status: label?.split(" · ")[1] ?? "",
      remainingCents: purchaseRemainingCents({ remainingBalance, byInvoice: entries, seriesId: item.series_id }),
      lastInvoice: lastInstallmentInvoice({ invoice, n, total, seriesId: item.series_id, byInvoice: entries }), invoice, item,
    };
  });
}

/** Pure (CP.66): as colunas da escada, da aberta até a última fatura que ainda tem parcela. */
export function ladderColumns(byInvoice) {
  const entries = (byInvoice ?? []).filter((e) => e?.invoice).sort((a, b) => compareInvoice(a.invoice, b.invoice));
  const open = Math.max(0, entries.findIndex((e) => e.status === "open"));
  const lastWith = entries.reduce((last, e, i) => ((e.installments ?? []).length > 0 ? i : last), -1);
  return lastWith < open ? [] : entries.slice(open, lastWith + 1);
}

const dayMonth = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? ""); return m ? `${Number(m[3])} ${monthShort(Number(m[2]))}.` : null; };
const endsAt = (s) => (s.lastInvoice ? s.lastInvoice.year * 12 + s.lastInvoice.month : Infinity);
const SORTS = { ends: (a, b) => endsAt(a) - endsAt(b), value: (a, b) => (b.amountCents ?? 0) - (a.amountCents ?? 0), progress: (a, b) => b.n / b.total - a.n / a.total, remaining: (a, b) => (b.remainingCents ?? -1) - (a.remainingCents ?? -1) };

/** Pure: busca, ordem e agrupamento da lista (produção: Agrupar por Compra/Categoria/Mês; Ordenar por Valor/Progresso/Restante). */
export function listView(series, { search, sortBy, groupBy, currency }) {
  const q = search.trim().toLocaleLowerCase("pt-BR");
  const shown = series.filter((s) => !q || [s.description, s.categoryName, fmtCents(s.amountCents, currency)].some((f) => String(f).toLocaleLowerCase("pt-BR").includes(q)));
  shown.sort((a, b) => SORTS[sortBy](a, b) || a.description.localeCompare(b.description, "pt"));
  if (groupBy === "purchase") return [{ name: null, rows: shown }];
  const groups = new Map();
  for (const s of shown) {
    const name = groupBy === "category" ? s.categoryName : s.lastInvoice ? `Termina em ${shortMonthYear(s.lastInvoice)}` : "Termina depois do período";
    groups.set(name, [...(groups.get(name) ?? []), s]);
  }
  return [...groups].map(([name, rows]) => ({ name: `${name} · ${rows.length}`, rows }));
}

const head = { ...TYPE.tableHead, color: T.inkLight };
const LIST_GRID = "minmax(0, 1.7fr) 120px minmax(0, 1.2fr) 100px 140px auto 36px"; // tokens-ok: colunas da lista (prancha)

function ListRow({ s, currency, onSeeEntries, onMenu }) {
  const pct = Math.max(0, Math.min(100, (s.n / s.total) * 100));
  const money = s.remainingCents != null && s.n < s.total ? fmtCents(s.remainingCents, currency) : null;
  return (
    <div data-testid="installment-row" style={{ display: "grid", gridTemplateColumns: LIST_GRID, gap: SPACE[16], alignItems: "center", padding: `${SPACE[12]}px ${SPACE[20]}px`, borderTop: `1px solid ${T.grayLight}` }}>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[4], minWidth: 0 }}>
        <span data-testid="installment-name" title={s.description} style={{ ...TYPE.rowName, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.description}</span>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[6], ...TYPE.rowMeta, color: T.inkLight }}>
          <CategoryPill name={s.categoryName} color={s.categoryColor} />{dayMonth(s.purchaseDate) ? `compra em ${dayMonth(s.purchaseDate)}` : null}
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
        <b style={{ ...TYPE.chipValue, color: T.ink }}>{`${s.n}/${s.total}`}</b>
        <span aria-hidden="true" style={{ display: "block", height: BAR_H.thin, borderRadius: RADIUS.pill, background: T.grayLight }}><span style={{ display: "block", height: "100%", width: `${pct}%`, borderRadius: RADIUS.pill, background: T.purple }} /></span>
      </span>
      <span style={{ ...TYPE.support, color: T.ink }}>{s.status ? `${s.status}${s.n < s.total ? " · " : ""}` : ""}{s.n < s.total ? <Strong>{money ?? "—"}</Strong> : null}</span>
      <b style={{ ...TYPE.chipValue, color: T.ink }}>{fmtCents(s.amountCents, currency)}</b>
      <span style={{ ...TYPE.note, color: T.inkLight }}>{s.lastInvoice ? `na fatura de ${shortMonthYear(s.lastInvoice)}` : "—"}</span>
      <Btn variant="secondary" size="sm" onClick={() => onSeeEntries(s)}>Ver lançamentos</Btn>
      <RowMenu ariaLabel="Mais ações: mover, estornar, excluir" items={[{ id: "move", label: "Mover" }, { id: "refund", label: "Lançar estorno" }, { id: "delete", label: "Excluir", tone: "danger" }]} onSelect={(m) => onMenu(m.id, s)} />
    </div>
  );
}

const LADDER_NOTE = "Cada linha é uma compra; cada coluna, uma fatura. O degrau mostra a parcela daquele mês, com “n/N”; o último degrau diz “última”, e depois dele a linha fica vazia, então o fim de cada compra se vê de relance. A fatura atual fica no tom cheio da categoria, as próximas no tom claro. Clicar num degrau abre a compra; clicar no mês abre a fatura. Com mais meses que a largura, a grade rola de lado com a coluna “Compra” presa.";
const stickyCell = { position: "sticky", left: 0, zIndex: 1, background: T.surface };

/** CP.64–CP.73: a Escada por fatura (compra × fatura). A coluna "Compra" fica presa ao rolar de lado. */
export function InstallmentLadder({ series, columns, currency, today, onOpenPurchase, onOpenInvoice }) {
  const todayYear = Number(today.slice(0, 4));
  const grid = { display: "grid", gridTemplateColumns: `minmax(220px, 1.6fr) repeat(${columns.length}, minmax(92px, 1fr))`, gap: SPACE[6], alignItems: "stretch", padding: `${SPACE[6]}px 0`, minWidth: 220 + columns.length * 98 }; // tokens-ok: coluna Compra mín. 220, meses mín. 92 (CP.66)
  return (
    <div data-testid="installment-ladder" role="table" aria-label="Parcelas de cada compra em cada fatura">
      <div data-testid="ladder-scroll" style={{ overflowX: "auto" }}>
        <div role="row" style={{ ...grid }}>
          <span data-testid="ladder-purchase" role="columnheader" style={{ ...stickyCell, ...head, padding: `0 ${SPACE[20]}px` }}>Compra</span>
          {columns.map((e) => {
            const current = e.status === "open";
            const label = current ? `${monthShort(e.invoice.month)} · atual` : e.invoice.year === todayYear ? monthShort(e.invoice.month) : shortMonthYear(e.invoice);
            return (
              <button key={keyOf(e.invoice)} type="button" role="columnheader" data-testid="ladder-month" data-key={keyOf(e.invoice)} onClick={() => onOpenInvoice(e.invoice)}
                style={{ ...head, border: "none", borderRadius: RADIUS.option, padding: `${SPACE[6]}px 0`, cursor: "pointer", background: current ? T.ink : "transparent", color: current ? T.surface : T.inkLight }}>{label}</button>
            );
          })}
        </div>
        {series.map((s) => (
          <div key={s.key} data-testid="ladder-row" role="row" style={grid}>
            <span data-testid="ladder-purchase" role="rowheader" style={{ ...stickyCell, display: "flex", flexDirection: "column", gap: SPACE[4], padding: `0 ${SPACE[20]}px`, minWidth: 0 }}>
              <b title={s.description} style={{ ...TYPE.rowName, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.description}</b>
              <span style={{ display: "flex", alignItems: "center", gap: SPACE[6], ...TYPE.rowMeta, color: T.inkLight }}><CategoryPill name={s.categoryName} color={s.categoryColor} />{s.status && s.n < s.total ? s.status : s.status}</span>
            </span>
            {columns.map((e) => {
              const items = (e.installments ?? []).filter((i) => seriesKey(i) === s.key);
              if (items.length === 0) {
                return <span key={keyOf(e.invoice)} data-testid="ladder-cell" role="cell" aria-label="sem parcela" style={{ ...TYPE.support, display: "flex", alignItems: "center", justifyContent: "center", minHeight: CONTROL_H.lg, border: `1px dashed ${T.border}`, borderRadius: RADIUS.control, color: T.inkGhost }}>—</span>;
              }
              const first = items[0];
              const cents = items.map((i) => toCents(i.amount));
              const sum = cents.some((c) => c == null) ? null : cents.reduce((a, c) => a + c, 0);
              const last = Number(first.installment_number) === Number(first.total_installments);
              const state = e.status === "open" ? "current" : last ? "last" : "future";
              const color = s.categoryColor ?? T.categoryNeutral;
              const full = state === "current";
              return (
                <button key={keyOf(e.invoice)} type="button" data-testid="ladder-cell" role="cell" data-state={state} onClick={() => onOpenPurchase(purchaseOf(first, e.invoice))}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: SPACE[2], minHeight: CONTROL_H.lg, padding: 0, border: "none", borderRadius: RADIUS.control, cursor: "pointer",
                    background: full ? color : colorTone(color, "tint"), color: full ? T.surface : T.ink, ...(last ? { boxShadow: `inset -4px 0 0 ${T.ink}` } : null) }}>{/* tokens-ok: marca do último degrau (CP.70) */}
                  <b style={{ ...TYPE.chipValue }}>{plain(sum, currency)}</b>
                  <small style={{ ...TYPE.caption, opacity: 0.85 }}>{`${first.installment_number}/${first.total_installments}${last ? " · última" : ""}`}</small>
                </button>
              );
            })}
          </div>
        ))}
        <div data-testid="ladder-total" role="row" style={{ ...grid, borderTop: `1px solid ${T.grayLight}` }}>
          <b data-testid="ladder-purchase" role="rowheader" style={{ ...stickyCell, ...TYPE.chipValue, color: T.ink, padding: `0 ${SPACE[20]}px` }}>Total por fatura</b>
          {columns.map((e) => <b key={keyOf(e.invoice)} data-testid="ladder-total-cell" role="cell" style={{ ...TYPE.chipValue, color: T.ink, textAlign: "center" }}>{plain(toCents(e.installments_amount), currency)}</b>)}
        </div>
      </div>
      <p style={{ ...TYPE.note, color: T.inkLight, margin: 0, padding: `${SPACE[12]}px ${SPACE[20]}px`, borderTop: `1px solid ${T.grayLight}` }}>{LADDER_NOTE}</p>
    </div>
  );
}

/**
 * CP.63–CP.65: "Parcelas neste cartão · N", com "Ver como" Lista · Escada por fatura (trocar não pede de novo). Erro de
 * `future-commitments` = "Não foi possível carregar as parcelas." uma vez só; sem parcelas o bloco some.
 */
export function InstallmentsSection({ future, series, columns, currency, today, onOpenPurchase, onOpenInvoice, onSeeEntries, onMenu }) {
  const [view, setView] = useState("list");
  const [search, setSearch] = useState("");
  const [groupBy, setGroupBy] = useState("purchase");
  const [sortBy, setSortBy] = useState("value");
  const groups = useMemo(() => listView(series, { search, sortBy, groupBy, currency }), [series, search, sortBy, groupBy, currency]);
  const box = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden", minWidth: 0 };
  if (future.status === "error" || (future.status === "ready" && future.byInvoice == null)) return <section data-testid="installments-section" style={box}><SectionError text="Não foi possível carregar as parcelas." onRetry={future.retry} /></section>;
  if (future.status !== "ready") return <section data-testid="installments-section" style={{ ...box, padding: SPACE[16] }}><Skel height={120} /></section>;
  if (series.length === 0) return null;
  return (
    <section data-testid="installments-section" aria-labelledby="installments-title" style={box}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], padding: `${SPACE[14]}px ${SPACE[20]}px` }}>
        <h2 id="installments-title" style={{ ...(view === "ladder" ? TYPE.cardTitle : TYPE.cardTitleMobile), color: T.ink, margin: 0 }}>{`Parcelas neste cartão · ${series.length}`}</h2>
        <SegmentedControl ariaLabel="Ver como" value={view} onChange={setView} options={[{ value: "list", label: "Lista" }, { value: "ladder", label: "Escada por fatura" }]} />
      </div>
      {view === "ladder" ? <InstallmentLadder series={series} columns={columns} currency={currency} today={today} onOpenPurchase={onOpenPurchase} onOpenInvoice={onOpenInvoice} /> : (
        <>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: SPACE[12], padding: `0 ${SPACE[20]}px ${SPACE[12]}px` }}>
            <input type="search" aria-label="Buscar parcela, categoria ou valor" placeholder="Buscar parcela, categoria ou valor…" value={search} onChange={(e) => setSearch(e.target.value)}
              style={{ ...TYPE.support, minHeight: CONTROL_H.md, minWidth: 0, flex: "1 1 220px", padding: `0 ${SPACE[12]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink }} />
            <span style={{ ...TYPE.note, color: T.inkLight }}>Agrupar por</span>
            <SegmentedControl ariaLabel="Agrupar por" value={groupBy} onChange={setGroupBy} options={[{ value: "purchase", label: "Compra" }, { value: "category", label: "Categoria" }, { value: "month", label: "Mês" }]} />
            <span style={{ ...TYPE.note, color: T.inkLight }}>Ordenar por</span>
            <SegmentedControl ariaLabel="Ordenar por" value={sortBy} onChange={setSortBy} options={[{ value: "value", label: "Valor" }, { value: "progress", label: "Progresso" }, { value: "remaining", label: "Restante" }]} />
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 900 }}>{/* tokens-ok: a lista rola de lado dentro do quadro (T4) */}
              <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: LIST_GRID, gap: SPACE[16], padding: `${SPACE[10]}px ${SPACE[20]}px`, background: T.bg, borderBottom: `1px solid ${T.border}`, ...head }}>
                <span>Compra</span><span>Parcela</span><span>Falta pagar</span><span>Por fatura</span><span>Última parcela</span><span /><span />
              </div>
              {groups.map((g) => (
                <div key={g.name ?? "all"}>
                  {g.name ? <div data-testid="installment-group" style={{ ...TYPE.chipLabel, color: T.inkMid, background: T.bg, padding: `${SPACE[8]}px ${SPACE[20]}px` }}>{g.name}</div> : null}
                  {g.rows.map((s) => <ListRow key={s.key} s={s} currency={currency} onSeeEntries={onSeeEntries} onMenu={onMenu} />)}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

// ---- celular (CC.49–CC.59)

const SEARCH_W = "calc(100% - 28px)"; // tokens-ok: largura da busca dentro do grupo (pad 14)
const ymd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? ""); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : null; };
const SORT_OPTIONS = [{ value: "ends", label: "termina antes" }, { value: "value", label: "valor" }, { value: "progress", label: "progresso" }, { value: "remaining", label: "restante" }];

/** CC.49: "Por mês" (a parcela da fatura aberta) e "Falta pagar" (as parcelas depois dela, N8); ausência é "—", nunca zero. */
export function MobileInstallmentNumbers({ openCents, fallCents, currency }) {
  return (
    <div data-testid="installment-numbers" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: `${SPACE[12]}px ${SPACE[14]}px`, display: "flex", justifyContent: "space-between", gap: SPACE[12] }}>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}><span style={{ ...TYPE.note, color: T.inkLight }}>Por mês</span><b style={{ ...MONEY_SIZES.figure, color: T.ink }}>{fmtCents(openCents, currency)}</b></span>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2], alignItems: "flex-end" }}><span style={{ ...TYPE.note, color: T.inkLight }}>Falta pagar</span><b style={{ ...MONEY_SIZES.figure, color: T.ink }}>{fmtCents(fallCents, currency)}</b></span>
    </div>
  );
}

function SortControl({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const current = SORT_OPTIONS.find((o) => o.value === value) ?? SORT_OPTIONS[0];
  return (
    <>
      <button ref={anchor} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ ...TYPE.rowMeta, minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, margin: `${-SPACE[12]}px 0`, padding: 0, color: T.inkGhost, background: "none", border: "none", cursor: "pointer", whiteSpace: "nowrap" }}>{`${current.label} ▾`}</button>
      {open ? (
        <AnchoredMenu anchorRef={anchor} onClose={() => setOpen(false)} width={200} aria-label="Ordenar parcelas" style={{ background: T.surface, borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[4] }}>
          {SORT_OPTIONS.map((o) => <MenuItem key={o.value} label={o.label.charAt(0).toUpperCase() + o.label.slice(1)} onSelect={() => { setOpen(false); onChange(o.value); }} />)}
        </AnchoredMenu>
      ) : null}
    </>
  );
}

/**
 * CC.50–CC.59: "Parcelas neste cartão · N" no celular. Uma linha por compra, na ordem do controle ("termina antes" primeiro): nome,
 * "compra dd/mm/aa · k/n · termina mmm/aa", barra k/n, valor por fatura e "falta R$ …"; toque abre a compra (`onOpenPurchase`). Busca só com
 * mais de 8 parcelas. Mesmos modelos do computador (`installmentSeries`, `listView`).
 */
export function MobileInstallmentsList({ future, series, currency, onOpenPurchase }) {
  const [sortBy, setSortBy] = useState("ends");
  const [search, setSearch] = useState("");
  const groups = useMemo(() => listView(series, { search, sortBy, groupBy: "purchase", currency }), [series, search, sortBy, currency]);
  if (future.status === "error" || (future.status === "ready" && future.byInvoice == null)) return <div data-testid="installments-section"><SectionError text="Não foi possível carregar as parcelas." onRetry={future.retry} /></div>;
  if (future.status !== "ready") return <div data-testid="installments-section" style={{ padding: CARD_PAD.mobile }}><Skel height={120} /></div>;
  if (series.length === 0) return null;
  return (
    <div data-testid="installments-section" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <RowGroup title={`Parcelas neste cartão · ${series.length}`} aside={<SortControl value={sortBy} onChange={setSortBy} />}>
        {series.length > 8 ? (
          <input type="search" aria-label="Buscar parcela, categoria ou valor" placeholder="Buscar parcela, categoria ou valor…" value={search} onChange={(e) => setSearch(e.target.value)}
            style={{ ...TYPE.support, display: "block", boxSizing: "border-box", width: SEARCH_W, minHeight: TOUCH_TARGET, margin: `0 ${SPACE[14]}px ${SPACE[6]}px`, padding: `0 ${SPACE[12]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink }} />
        ) : null}
        {groups[0].rows.map((s) => {
          const falta = s.n < s.total ? `falta ${fmtCents(s.remainingCents, currency)}` : null;
          return (
            <PhoneRow key={s.key} name={s.description} progress={s.n / s.total} chevron onPress={(event) => onOpenPurchase(s, event)}
              meta={`${ymd(s.purchaseDate) ? `compra ${ymd(s.purchaseDate)} · ` : ""}${s.n}/${s.total}${s.lastInvoice ? ` · termina ${shortMonthYear(s.lastInvoice)}` : ""}`}
              value={<span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: SPACE[2] }}><span style={{ ...MONEY_SIZES.row, color: T.ink }}>{fmtCents(s.amountCents, currency)}</span>{falta ? <span style={{ ...TYPE.note, color: T.inkLight }}>{falta}</span> : null}</span>} />
          );
        })}
      </RowGroup>
    </div>
  );
}

/** CC.57–CC.58: "Quando alivia": a fatura que fica mais leve, "termina {compra} ({N}/{N})" e "−R$ …" (o valor da última parcela). */
export function MobileReliefGroup({ rows }) {
  return (
    <RowGroup title="Quando alivia">
      {rows.map((r) => <PhoneRow key={r.key} name={r.title} meta={r.detail} value={<span style={{ ...MONEY_SIZES.row, color: T.greenDeep }}>{r.valueText}</span>} />)}
    </RowGroup>
  );
}
