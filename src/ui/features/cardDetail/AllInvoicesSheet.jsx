import { useMemo } from "react";

import { HubDialog } from "../cardHub/HubDialog.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { SkelText } from "../../components/Skeleton.jsx";
import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { compareInvoice, fmtCents, monthName, toCents } from "../cards/model/format.js";
import { invoiceSituation } from "../cards/model/invoiceStatus.js";
import { useInvoiceHistory } from "../cards/model/hooks/useInvoiceHistory.js";

/**
 * D102: as linhas de "Ver todas as faturas": history (até 24) + a aberta (já vem no history) + as previstas de `by_invoice`
 * depois da aberta, da mais recente para a mais antiga. Uma linha = mês · situação · valor.
 */
export function allInvoiceRows({ invoices, byInvoice, today }) {
  const real = (invoices ?? []).map((i) => ({ key: `${i.year}-${i.month}`, year: i.year, month: i.month, totalCents: i.totalCents, currency: i.currency, situation: invoiceSituation(i, today) }));
  const forecast = (byInvoice ?? []).filter((e) => e.status === "forecast" && e.invoice).map((e) => ({
    key: `${e.invoice.year}-${e.invoice.month}`, year: e.invoice.year, month: e.invoice.month, totalCents: toCents(e.projected_total), currency: null,
    situation: { kind: "forecast", label: "Prevista" },
  }));
  return [...real, ...forecast].sort((a, b) => compareInvoice(b, a));
}

/** "Ver todas as faturas" (MN.01): janela com todas as faturas do cartão; tocar numa abre a fatura na aba Faturas. */
export function AllInvoicesSheet({ organizationId, card, byInvoice, today, isMobile, onSelect, onClose }) {
  const history = useInvoiceHistory({ organizationId, card, months: 24, today });
  const rows = useMemo(() => allInvoiceRows({ invoices: history.invoices, byInvoice, today }), [history.invoices, byInvoice, today]);
  return (
    <HubDialog title="Todas as faturas" isMobile={isMobile} onClose={onClose} width={520}>
      <div style={{ padding: `${SPACE[8]}px ${SPACE[12]}px ${SPACE[16]}px`, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
        {history.status === "loading" || history.status === "idle" ? <SkelText sample="novembro de 2026 · Aberta · R$ 1.638,25" style={TYPE.rowText} /> : null}
        {history.status === "error" ? (
          <div role="status" style={{ ...TYPE.support, color: T.inkMid, display: "flex", flexDirection: "column", gap: SPACE[8], alignItems: "flex-start" }}>
            <span>Não foi possível carregar as faturas.</span>
            <button type="button" onClick={history.retry} style={{ ...TYPE.button, minHeight: 40, padding: `0 ${SPACE[16]}px`, border: `1px solid ${T.border}`, borderRadius: 10, background: T.surface, color: T.ink, cursor: "pointer" }}>Tentar de novo</button>{/* tokens-ok: botão de erro do bloco */}
          </div>
        ) : null}
        {history.status === "ready" ? rows.map((row) => (
          <button key={row.key} type="button" data-testid="all-invoices-row" onClick={() => onSelect({ year: row.year, month: row.month })}
            style={{ display: "flex", alignItems: "center", gap: SPACE[12], padding: `${SPACE[10]}px ${SPACE[8]}px`, background: "none", border: "none", borderRadius: 10, cursor: "pointer", textAlign: "left" }}>{/* tokens-ok: linha da lista */}
            <span style={{ ...TYPE.rowName, color: T.ink, flex: 1, minWidth: 0 }}>{`${monthName(row.month)} de ${row.year}`}</span>
            <StatusPill status={row.situation.kind === "no-value" || row.situation.kind === "forecast" ? "empty" : row.situation.kind} label={row.situation.label} />
            <span style={{ ...TYPE.rowName, color: T.ink, minWidth: 100, textAlign: "right" }}>{fmtCents(row.totalCents, row.currency ?? card?.currency)}</span>
          </button>
        )) : null}
      </div>
    </HubDialog>
  );
}
