import { RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { StatusPill } from "../../components/StatusPill.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { colorTone } from "../../tokens.js";
import { compareInvoice, ddmm, fmtCents, monthName, shortMonthYear, toCents } from "../cards/model/format.js";
import { invoiceSituation } from "../cards/model/invoiceStatus.js";

const PAST_TILES = 3;
const FORECAST_TILES = 2;
const keyOf = (i) => `${i.year}-${i.month}`;
const sameMonth = (a, b) => Boolean(a && b) && a.year === b.year && a.month === b.month;

/**
 * LF.02–LF.12: as tiles da linha das faturas. Pagas (as 3 mais recentes + qualquer não paga mais antiga), a aberta e as 2
 * primeiras previstas de `by_invoice`; a fatura escolhida que ficou de fora entra na ordem. Mês sem fatura nunca vira tile
 * (nem R$ 0,00). `byInvoice: null` (a leitura falhou) = sem previstas e sem link. A tile "prevista" vale `projected_total` (D29) e
 * a linha menor `posted_amount` (D30). O link "até {mmm/aa} →" vai até a última entrada com parcelas (D31).
 */
export function stripTiles({ invoices, byInvoice, today, selected = null }) {
  const list = [...(invoices ?? [])].filter((i) => i.year != null && i.month != null).sort(compareInvoice);
  const open = list.filter((i) => i.status === "open");
  const past = list.filter((i) => i.status !== "open");
  const recent = new Set(past.slice(-PAST_TILES).map(keyOf));
  const pastTiles = past.filter((i) => recent.has(keyOf(i)) || i.status !== "paid");
  const forecasts = (byInvoice ?? []).filter((e) => e.status === "forecast" && e.invoice).sort((a, b) => compareInvoice(a.invoice, b.invoice));
  const tileOf = (invoice, kind) => ({ kind, key: keyOf(invoice), year: invoice.year, month: invoice.month, invoice, totalCents: invoice.totalCents, postedCents: null, situation: invoiceSituation(invoice, today) });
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
  minWidth: 0, padding: `${SPACE[12]}px ${SPACE[14]}px`, borderRadius: RADIUS.chip, cursor: "pointer",
  background: T.surface, border: `${selected ? 2 : 1}px solid ${selected ? T.ink : T.border}`, // tokens-ok: realce da tile escolhida (LF.02)
});

function Tile({ tile, selected, currency, color, onSelect }) {
  const forecast = tile.kind === "forecast";
  const dueLabel = forecast ? "prevista" : `vence ${ddmm(tile.invoice.dueDate)}`;
  const label = `${monthName(tile.month)} · ${dueLabel}`;
  return (
    <button type="button" data-testid="strip-tile" data-kind={tile.kind} data-selected={selected ? "true" : "false"} aria-pressed={selected}
      aria-label={`Fatura de ${monthName(tile.month)}${forecast ? " prevista" : ""}`} onClick={() => onSelect(tile)}
      style={{ ...tileBox(selected), ...(forecast ? { background: colorTone(color, "tint"), borderStyle: "dashed" } : null) }}>
      <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{label}</span>
      <span style={{ ...TYPE.kpi, color: tile.totalCents == null ? T.inkLight : T.ink }}>{fmtCents(tile.totalCents, currency)}</span>
      {forecast
        ? (tile.postedCents != null ? <span style={{ ...TYPE.rowMeta, color: T.inkMid }}>{fmtCents(tile.postedCents, currency)} já lançados</span> : null)
        : <StatusPill status={tile.situation.kind === "no-value" ? "empty" : tile.situation.kind} label={tile.situation.label} />}
    </button>
  );
}

/** Linha das faturas (MC.09, LF.01–LF.12). `loading` = esqueleto na 1ª visita. */
export function InvoiceStrip({ tiles, link, selectedKey, currency, color, loading = false, onSelect, onOpenCommitments, onOpenAll }) {
  if (loading) {
    return (
      <div data-testid="invoice-strip-skeleton" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: SPACE[12] }}>
        {Array.from({ length: 5 }, (_, i) => <SkelBlock key={i} height={88} radius={RADIUS.chip} />)}
        <SkelText sample="Ver todas as faturas" style={TYPE.link} />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
      <div role="group" aria-label="Faturas do cartão" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(tiles.length, 1) + (link ? 1 : 0)}, minmax(0, 1fr))`, gap: SPACE[12] }}>
        {tiles.map((tile) => <Tile key={tile.key} tile={tile} selected={tile.key === selectedKey} currency={currency} color={color} onSelect={onSelect} />)}
        {link ? (
          <button type="button" onClick={onOpenCommitments} style={{ ...tileBox(false), borderStyle: "dashed", justifyContent: "center", background: "transparent" }}>
            <span style={{ ...TYPE.link, color: T.blue }}>{link.label}</span>
            <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{link.hint}</span>
          </button>
        ) : null}
      </div>
      <button type="button" onClick={onOpenAll} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: `0 ${SPACE[4]}px`, minHeight: 40, alignSelf: "flex-start", cursor: "pointer" }}>Ver todas as faturas</button>
    </div>
  );
}
