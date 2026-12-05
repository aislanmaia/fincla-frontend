import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { CategoryPill } from "../../components/CategoryPill.jsx";
import { mapInvoiceItemToUi } from "../../data/creditCardsAdapter.js";
import { fmtSignedCents, monthShort, parseYmd, toCents } from "../cards/model/format.js";

/** "27 nov." (FA.51) a partir de "2026-11-27". */
const shortDate = (key) => { const p = parseYmd(key); return p ? `${p.d} ${monthShort(p.m)}.` : "—"; };

const LIMIT = 3;

/** FA.51: os 3 lançamentos mais recentes da fatura: data da compra, empate pelo id (o maior primeiro). */
export function recentItems(items, limit = LIMIT) {
  return (items ?? [])
    .map((raw) => ({ ...mapInvoiceItemToUi(raw), transactionIdRaw: raw.transaction_id ?? raw.id, rawAmount: raw.amount }))
    .sort((a, b) => (b.dataKey ?? "").localeCompare(a.dataKey ?? "") || Number(b.id) - Number(a.id))
    .slice(0, limit);
}

/**
 * FA.50/FA.51: "Itens recentes". Cada linha abre o Extrato desta fatura com a compra destacada (`onOpenItem(item)`); o link do título
 * abre o Extrato sem item aberto (`onViewAll`). Valor: gasto "−R$", estorno "+R$"; nunca recortado de texto formatado.
 */
export function RecentItems({ items, currency, onOpenItem, onViewAll }) {
  const rows = recentItems(items);
  if (rows.length === 0) return null;
  return (
    <section data-testid="recent-items" aria-label="Itens recentes" style={{ display: "flex", flexDirection: "column", gap: SPACE[6], minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[8] }}>
        <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Itens recentes</h2>
        <button type="button" onClick={onViewAll} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>Ver todos na aba Extrato</button>
      </div>
      {rows.map((item) => {
        const cents = toCents(item.rawAmount);
        const signed = cents == null ? null : item.isRefund ? Math.abs(cents) : -Math.abs(cents);
        return (
          <button key={item.id} type="button" data-testid="recent-item" onClick={() => onOpenItem(item)}
            style={{ display: "flex", alignItems: "center", gap: SPACE[10], minHeight: 40, padding: 0, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer", textAlign: "left", width: "100%" }}>
            <span style={{ ...TYPE.note, color: T.inkLight, width: 52, flexShrink: 0 }}>{shortDate(item.dataKey)}</span>{/* tokens-ok: coluna da data curta (27 nov.) */}
            <b style={{ ...TYPE.chipValue, color: T.ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.desc}</b>
            <CategoryPill name={item.cat} color={item.catColor} />
            <b style={{ ...TYPE.chipValue, color: T.ink, width: 100, textAlign: "right", flexShrink: 0 }}>{fmtSignedCents(signed, currency)}</b>{/* tokens-ok: coluna do valor assinado */}
            <span aria-hidden="true" style={{ color: T.inkFaint, marginLeft: SPACE[4] }}>›</span>
          </button>
        );
      })}
    </section>
  );
}
