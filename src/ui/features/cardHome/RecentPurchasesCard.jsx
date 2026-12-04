import React from "react";

import { CategoryPill } from "../../components/CategoryPill.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { pickCategoryTagFromApiTransaction } from "../../data/transactionsAdapter.js";
import { formatMoneyAbs } from "../../money/formatMoney.js";
import { RADIUS, SPACE, T } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { ABSENT, ddmm } from "../cards/model/format.js";
import { installmentLabel } from "../cards/model/installments.js";
import { Panel, SectionError } from "./HubTile.jsx";

const PAD_MOBILE = "4px 16px 6px"; // tokens-ok: card do celular, pad 4 16 6 (prancha 04/12)

export const RECENT_EMPTY = "Nenhuma compra neste cartão ainda.";
export const RECENT_FAILED = "Não foi possível carregar as compras.";

/** Texto do valor da linha (TI.69): compra "−R$ 216,30"; estorno "+R$ 216,30"; sem valor "—" (nunca zero). */
export function purchaseAmountText(row, cardCurrency) {
  const text = formatMoneyAbs(row.value, row.value_currency ?? cardCurrency);
  if (text == null) return ABSENT;
  return `${row.type === "refund" ? "+" : "−"}${text}`;
}

function parcel(row) {
  const info = Array.isArray(row.installment_info) && row.installment_info.length === 1 ? row.installment_info[0] : null;
  const label = info ? installmentLabel(info.installment_number, info.total_installments) : null;
  return label ? `parcela ${label}` : null;
}

function Line({ row, cardCurrency, layout, onOpen }) {
  const [hover, setHover] = React.useState(false);
  const tag = pickCategoryTagFromApiTransaction(row);
  const category = tag?.custom_name || tag?.label || tag?.name || null;
  // Parcela mostra a data da COMPRA (a `date` da parcela é o vencimento); à vista, a da própria compra.
  const info = Array.isArray(row.installment_info) && row.installment_info.length === 1 ? row.installment_info[0] : null;
  const date = ddmm(String(info?.purchase_date ?? row.date ?? "").slice(0, 10));
  const parcelText = parcel(row);
  const amount = <span style={{ ...MONEY_SIZES.row, color: row.type === "refund" ? T.greenDeep : T.ink, whiteSpace: "nowrap", textAlign: "right" }}>{purchaseAmountText(row, cardCurrency)}</span>;
  const name = <span style={{ ...TYPE.rowName, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{row.description}</span>;
  const pill = category ? <CategoryPill name={category} color={tag?.color ?? null} /> : null;
  const base = { width: "100%", boxSizing: "border-box", border: "none", borderTop: `1px solid ${T.grayLight}`, background: hover ? T.surfaceHov : "transparent", font: "inherit", color: T.ink, textAlign: "left", cursor: "pointer", alignItems: "center" };
  const events = { onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false), onClick: () => onOpen?.(row) };
  if (layout === "mobile") {
    // Prancha 04/12: dois andares. Em cima nome (reticências) e valor; embaixo a data e, se parcelada, "· parcela 1/M · falta M−1" (TI.69).
    return (
      <button type="button" data-purchase={row.id} {...events} style={{ ...base, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", columnGap: SPACE[12], rowGap: SPACE[2], minHeight: 52, padding: `${SPACE[10]}px 0` }}> {/* tokens-ok: linha do celular mín. 52 (prancha 04/12) */}
        {name}{amount}
        <span style={{ gridColumn: "1 / -1", ...TYPE.rowMeta, color: T.inkLight }}>{parcelText ? `${date} · ${parcelText}` : date}</span>
      </button>
    );
  }
  if (layout === "one-line") {
    return (
      <button type="button" data-purchase={row.id} {...events} style={{ ...base, display: "grid", gridTemplateColumns: "52px minmax(0,1fr) auto 104px", gap: SPACE[12], minHeight: 46, padding: 0 }}> {/* tokens-ok: linha do 2560 (TI.70) */}
        <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{date}</span>{name}{pill ?? <span />}{amount}
      </button>
    );
  }
  return (
    <button type="button" data-purchase={row.id} {...events} style={{ ...base, display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gridTemplateAreas: '"desc desc v" "date cp cp"', columnGap: SPACE[10], rowGap: SPACE[4], padding: `${SPACE[10]}px 0`, minHeight: 46 }}> {/* tokens-ok: linha de 2 andares mín. 46 (TI.69) */}
      <span style={{ gridArea: "desc", display: "flex", minWidth: 0 }}>{name}</span>
      <span style={{ gridArea: "v" }}>{amount}</span>
      <span style={{ gridArea: "date", ...TYPE.rowMeta, color: T.inkLight }}>{date}</span>
      <span style={{ gridArea: "cp", display: "flex", alignItems: "center", gap: SPACE[8], minWidth: 0 }}>
        {pill}
        {parcelText ? <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{parcelText}</span> : null}
      </span>
    </button>
  );
}

/**
 * "Últimas compras" (TI.67–TI.71): as `limit` compras mais recentes do cartão em foco (4; 6 com 1 cartão), mais recente primeiro.
 * `layout`: `two-floors` (computador e 1920), `one-line` (2560), `mobile` (seção fora do card, sem pílula). `state`: `loading` (esqueleto de
 * `limit` linhas), `error` ("Não foi possível carregar as compras." + "Tentar de novo"), `ready` (vazio: "Nenhuma compra neste cartão ainda.").
 * Cada linha abre o painel da compra (`onOpenPurchase`, de `useCardActions`); "Ver extrato" abre o Extrato do cartão.
 */
export function RecentPurchasesCard({ state, rows, limit = 4, cardCurrency, layout = "two-floors", onOpenPurchase, onSeeStatement, onRetry }) {
  const mobile = layout === "mobile";
  const heading = mobile ? <b style={{ ...TYPE.sheetTitle, color: T.ink }}>Últimas compras</b> : <b style={{ ...TYPE.cardTitle, color: T.ink }}>Últimas compras</b>;
  const link = <button type="button" onClick={onSeeStatement} style={{ ...TYPE.link, display: "inline-flex", alignItems: "center", gap: SPACE[4], padding: 0, minHeight: mobile ? 44 : undefined, border: "none", background: "transparent", color: T.blue, textDecoration: "none", cursor: "pointer" }}>Ver extrato{mobile ? <span aria-hidden="true">›</span> : null}</button>;
  let body;
  if (state === "loading") body = Array.from({ length: limit }, (_, i) => <SkelBlock key={i} height={46} />);
  else if (state === "error") body = <SectionError message={RECENT_FAILED} onRetry={onRetry} />;
  else if (!rows || rows.length === 0) body = <span style={{ ...TYPE.rowText, color: T.inkLight, padding: `${SPACE[8]}px 0` }}>{RECENT_EMPTY}</span>;
  else body = rows.slice(0, limit).map((row) => <Line key={row.id} row={row} cardCurrency={cardCurrency} layout={layout} onOpen={onOpenPurchase} />);
  const card = (
    <Panel data-block="recent" aria-label="Últimas compras" style={{ gap: SPACE[2], flex: 1, padding: mobile ? PAD_MOBILE : `${SPACE[20]}px ${SPACE[20]}px ${SPACE[8]}px` }}>
      {mobile
        ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}>{heading}{link}</div>
        : <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingBottom: SPACE[6] }}>{heading}{link}</div>}
      {body}
    </Panel>
  );
  return card;
}
