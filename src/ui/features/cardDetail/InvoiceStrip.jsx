import { useCallback, useEffect, useRef, useState } from "react";

import { PILL_PAD, RADIUS, SIZE, SPACE, T } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SkelBlock } from "../../components/Skeleton.jsx";
import { compareInvoice, ddmm, fmtCents, monthName, monthShort, shortMonthYear, toCents } from "../cards/model/format.js";
import { invoiceDates } from "../cards/model/cardLabels.js";
import { invoiceSituation, toInvoice } from "../cards/model/invoiceStatus.js";

const PILL_TONES = {
  overdue: { bg: T.redLight, fg: T.redDeep }, open: { bg: T.blueLight, fg: T.blueDeep }, closed: { bg: T.amberLight, fg: T.amberInk },
  paid: { bg: T.greenLight, fg: T.greenDeep }, empty: { bg: T.grayLight, fg: T.inkMid },
};
/**
 * Selo da situação dentro da tile. Igual ao `StatusPill`, mas QUEBRA a linha (o do componente é `nowrap` e "Aberta · fecha em 2 dias"
 * passava da tile a 1440): o texto nunca sai da tile e nenhum valor é cortado.
 */
function TilePill({ status, label }) {
  if (!label) return null;
  const tone = PILL_TONES[status] ?? PILL_TONES.empty;
  return <span data-status={status} style={{ ...TYPE.stateTag, display: "inline-block", boxSizing: "border-box", maxWidth: "100%", padding: PILL_PAD, borderRadius: RADIUS.chip, background: tone.bg, color: tone.fg, whiteSpace: "normal", overflowWrap: "anywhere" }}>{label}</span>;
}

const PAST_TILES = 3;
const FORECAST_TILES = 2;
const keyOf = (i) => `${i.year}-${i.month}`;
const sameMonth = (a, b) => Boolean(a && b) && a.year === b.year && a.month === b.month;

/**
 * LF.02–LF.12: as tiles da linha das faturas. Pagas (as 3 mais recentes + qualquer não paga mais antiga), a aberta e as 2
 * primeiras previstas de `by_invoice`; a fatura escolhida que ficou de fora entra na ordem. Mês sem fatura nunca vira tile
 * (nem R$ 0,00): previsto 0 e nada lançado = "mês sem nada", fica de fora. A aberta que ainda não tem lançamento (`invoices/current` null,
 * como no cartão que fecha no dia 1) não está em `invoices`: vem da entrada "open" de `by_invoice` e a tile diz "Sem compras neste
 * ciclo" com valor "—". `byInvoice: null` (a leitura falhou) = sem previstas e sem link. A tile "prevista" vale `projected_total` (D29) e
 * a linha menor `posted_amount` (D30). O link "até {mmm/aa} →" vai até a última entrada com parcelas (D31).
 */
const isNothing = (e) => toCents(e.projected_total) === 0 && (toCents(e.posted_amount) ?? 0) === 0;

/** Aberta sem lançamento: a fatura "vazia" que o backend ainda não materializou (`by_invoice[].status === "open"`). */
function emptyOpenFrom(entry, card, today) {
  const { year, month } = entry.invoice;
  const dates = card ? invoiceDates(card, { year, month }) : {};
  return toInvoice({ year, month, status: "open", closing_date: dates.closingDate ?? null, due_date: dates.dueDate ?? null, total_amount: entry.posted_amount ?? null, items_count: toCents(entry.posted_amount) === 0 ? 0 : null }, card?.currency ?? null, { today });
}

export function stripTiles({ invoices, byInvoice, today, selected = null, card = null }) {
  const list = [...(invoices ?? [])].filter((i) => i.year != null && i.month != null).sort(compareInvoice);
  const openEntry = (byInvoice ?? []).find((e) => e.status === "open" && e.invoice?.year != null && e.invoice?.month != null);
  if (openEntry && !list.some((i) => i.status === "open") && !list.some((i) => i.year === openEntry.invoice.year && i.month === openEntry.invoice.month)) list.push(emptyOpenFrom(openEntry, card, today));
  list.sort(compareInvoice);
  const open = list.filter((i) => i.status === "open");
  const past = list.filter((i) => i.status !== "open");
  const recent = new Set(past.slice(-PAST_TILES).map(keyOf));
  const pastTiles = past.filter((i) => recent.has(keyOf(i)) || i.status !== "paid");
  const forecasts = (byInvoice ?? []).filter((e) => e.status === "forecast" && e.invoice && !isNothing(e)).sort((a, b) => compareInvoice(a.invoice, b.invoice));
  const tileOf = (invoice, kind) => ({ kind, key: keyOf(invoice), year: invoice.year, month: invoice.month, invoice, totalCents: invoiceSituation(invoice, today).kind === "empty" ? null : invoice.totalCents, postedCents: null, situation: invoiceSituation(invoice, today) });
  const forecastTile = (e) => ({ kind: "forecast", key: keyOf(e.invoice), year: e.invoice.year, month: e.invoice.month, invoice: null, totalCents: toCents(e.projected_total), postedCents: toCents(e.posted_amount), situation: null });
  const tiles = [
    ...pastTiles.map((i) => tileOf(i, "past")),
    ...open.map((i) => tileOf(i, "open")),
    ...forecasts.slice(0, FORECAST_TILES).map(forecastTile),
  ];
  if (selected && !tiles.some((t) => sameMonth(t, selected))) {
    const found = list.find((i) => sameMonth(i, selected));
    const entry = forecasts.find((e) => sameMonth(e.invoice, selected));
    if (found) tiles.push(tileOf(found, found.status === "open" ? "open" : "past"));
    else if (entry) tiles.push(forecastTile(entry));
    tiles.sort(compareInvoice);
  }
  const lastWithInstallments = [...(byInvoice ?? [])].filter((e) => e.invoice && (toCents(e.installments_amount) ?? 0) > 0).sort((a, b) => compareInvoice(a.invoice, b.invoice)).at(-1);
  const link = lastWithInstallments ? { label: `até ${shortMonthYear(lastWithInstallments.invoice)} →`, hint: "ver em Compromissos" } : null;
  return { tiles, link };
}

const tileBox = (selected) => ({
  display: "flex", flexDirection: "column", gap: SPACE[4], alignItems: "flex-start", textAlign: "left", boxSizing: "border-box",
  flex: "1 1 0", minWidth: 120, padding: `${SPACE[10]}px ${SPACE[14]}px`, borderRadius: RADIUS.chip, cursor: "pointer",
  background: selected ? T.bg : T.surface, border: `${selected ? 2 : 1}px solid ${selected ? T.ink : T.border}`, // tokens-ok: borda 2 da tile escolhida (LF.05)
});

function Tile({ tile, selected, currency, onSelect, rove }) {
  const forecast = tile.kind === "forecast";
  const label = forecast ? `${monthName(tile.month)} · prevista` : selected ? `${monthName(tile.month)} · vence ${ddmm(tile.invoice.dueDate)}` : monthName(tile.month);
  return (
    <button type="button" role="tab" aria-selected={selected} data-testid="strip-tile" data-kind={tile.kind} data-selected={selected ? "true" : "false"}
      {...rove} onClick={() => onSelect(tile)} style={tileBox(selected)}>
      <span style={{ ...(selected && !forecast ? TYPE.chipLabel : TYPE.rowMeta), color: selected && !forecast ? T.ink : T.inkLight }}>{label}</span>
      {tile.situation?.kind === "empty" ? null : <span style={{ ...MONEY_SIZES.kpiMobile, color: tile.totalCents == null ? T.inkLight : T.ink }}>{fmtCents(tile.totalCents, currency)}</span>}
      {forecast
        ? (tile.postedCents != null ? <span style={{ ...TYPE.note, color: T.inkLight }}>{fmtCents(tile.postedCents, currency)} já lançados</span> : null)
        : <TilePill status={tile.situation.kind === "no-value" ? "empty" : tile.situation.kind} label={tile.situation.label} />}
    </button>
  );
}

/**
 * Navegação por teclado do tablist das faturas (roving tabindex): só uma aba entra na ordem do Tab (a que tem o foco, senão a
 * escolhida, senão a primeira); setas, Home e End movem o FOCO (dando a volta nas pontas); Enter/Espaço escolhem, pelo clique do botão.
 */
function useRovingTabs(tiles, selectedKey) {
  const [focusKey, setFocusKey] = useState(null);
  useEffect(() => { setFocusKey(null); }, [selectedKey]);
  const stop = tiles.some((t) => t.key === focusKey) ? focusKey : tiles.some((t) => t.key === selectedKey) ? selectedKey : tiles[0]?.key ?? null;
  const tabProps = (key) => ({ tabIndex: key === stop ? 0 : -1, onFocus: () => setFocusKey(key) });
  const onKeyDown = useCallback((event) => {
    const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]')];
    const at = tabs.indexOf(event.target.closest?.('[role="tab"]'));
    if (at < 0 || tabs.length === 0) return;
    const last = tabs.length - 1;
    const next = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key];
    if (next == null) return;
    event.preventDefault();
    tabs[next].focus();
  }, []);
  return { tabProps, onKeyDown };
}

const CHIP_WORD = { paid: "paga", open: "aberta", empty: "aberta", closed: "fechada", overdue: "vencida" };

/** LF.13: chip de mês do celular ("out · paga" + valor; a prevista sem a linha menor). Mínimo 48, rola de lado, escolhido borda 2. */
function Chip({ tile, selected, currency, onSelect, chipRef, rove }) {
  const forecast = tile.kind === "forecast";
  const word = forecast ? "prevista" : CHIP_WORD[tile.situation?.kind] ?? "";
  return (
    <button ref={chipRef} type="button" role="tab" aria-selected={selected} data-testid="strip-tile" data-kind={tile.kind} data-selected={selected ? "true" : "false"} {...rove} onClick={() => onSelect(tile)}
      style={{
        display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1, flex: "0 0 auto", minHeight: SIZE.cardChipHeightMobile, boxSizing: "border-box", // tokens-ok: gap 1 do chip (LF.13)
        padding: `${SPACE[6]}px ${SPACE[12]}px`, borderRadius: RADIUS.chip, cursor: "pointer", textAlign: "left", whiteSpace: "nowrap",
        background: selected ? T.bg : T.surface, border: `${selected ? 2 : 1}px solid ${selected ? T.ink : T.border}`, // tokens-ok: borda 2 do chip escolhido (LF.13)
      }}>
      <span style={{ ...(selected ? TYPE.captionStrong : TYPE.caption), color: selected ? T.ink : T.inkLight }}>{`${monthShort(tile.month)}${word ? ` · ${word}` : ""}`}</span>
      {tile.situation?.kind === "empty" ? null : <span style={{ ...MONEY_SIZES.row, color: tile.totalCents == null ? T.inkLight : T.ink }}>{fmtCents(tile.totalCents, currency)}</span>}
    </button>
  );
}

function ChipRow({ tiles, selectedKey, currency, onSelect }) {
  const selectedRef = useRef(null);
  useEffect(() => { selectedRef.current?.scrollIntoView?.({ inline: "center", block: "nearest" }); }, [selectedKey, tiles.length]);
  const { tabProps, onKeyDown } = useRovingTabs(tiles, selectedKey);
  return (
    <div role="tablist" aria-label="Faturas do cartão" data-testid="strip-chips" onKeyDown={onKeyDown} style={{ display: "flex", gap: SPACE[8], overflowX: "auto", paddingBottom: SPACE[2], maxWidth: "100%" }}>
      {tiles.map((tile) => <Chip key={tile.key} tile={tile} selected={tile.key === selectedKey} currency={currency} onSelect={onSelect} chipRef={tile.key === selectedKey ? selectedRef : null} rove={tabProps(tile.key)} />)}
    </div>
  );
}

/** Linha das faturas (LF.01–LF.12). `loading` = esqueleto na 1ª visita (4 tiles). */
export function InvoiceStrip({ tiles, link, selectedKey, currency, loading = false, mobile = false, onSelect, onOpenCommitments }) {
  if (loading && mobile) {
    return <div data-testid="invoice-strip-skeleton" style={{ display: "flex", gap: SPACE[8], overflow: "hidden" }}>{Array.from({ length: 3 }, (_, i) => <SkelBlock key={i} height={SIZE.cardChipHeightMobile} radius={RADIUS.chip} width={104} />)}</div>;
  }
  if (mobile) return <ChipRow tiles={tiles} selectedKey={selectedKey} currency={currency} onSelect={onSelect} />;
  if (loading) {
    return (
      <div data-testid="invoice-strip-skeleton" style={{ display: "flex", flexWrap: "wrap", gap: SPACE[10] }}>
        {Array.from({ length: 4 }, (_, i) => <SkelBlock key={i} height={88} radius={RADIUS.chip} style={{ flex: "1 1 0", minWidth: 120 }} width="auto" />)}
      </div>
    );
  }
  return <DesktopStrip tiles={tiles} link={link} selectedKey={selectedKey} currency={currency} onSelect={onSelect} onOpenCommitments={onOpenCommitments} />;
}

/** Computador: o tablist só tem abas; o link "até {mmm/aa} →" é um botão vizinho, fora dele (não é uma aba). */
function DesktopStrip({ tiles, link, selectedKey, currency, onSelect, onOpenCommitments }) {
  const { tabProps, onKeyDown } = useRovingTabs(tiles, selectedKey);
  return (
    <div style={{ display: "flex", gap: SPACE[10], alignItems: "stretch" }}>
      <div role="tablist" aria-label="Faturas do cartão" onKeyDown={onKeyDown} style={{ display: "flex", flexWrap: "wrap", gap: SPACE[10], flex: `${Math.max(tiles.length, 1)} 1 0`, minWidth: 0 }}>
        {tiles.map((tile) => <Tile key={tile.key} tile={tile} selected={tile.key === selectedKey} currency={currency} onSelect={onSelect} rove={tabProps(tile.key)} />)}
      </div>
      {link ? (
        <button type="button" data-testid="strip-link" onClick={onOpenCommitments} style={{ ...tileBox(false), borderStyle: "dashed", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
          <span style={{ ...TYPE.link, color: T.inkMid }}>{link.label}</span>
          <span style={{ ...TYPE.rowMeta, color: T.inkMid }}>{link.hint}</span>
        </button>
      ) : null}
    </div>
  );
}
