import React, { useState } from "react";
import { Card } from "../../components/primitives";
import { fmtTotals, sumByCurrency } from "../consultant/consultantCurrency.js";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";
import { useUpcomingRecurrences } from "./useUpcomingRecurrences.js";

const DESKTOP_LIMIT = 3;
const MOBILE_LIMIT = 2;
const LINK = { ...G, background: "none", border: "none", padding: 0, fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer", textAlign: "left" };

/** Linha do desktop: dia grande + mês curto, nome, valor (prancha "Próximos 14 dias"). */
function DesktopRow({ row, fmt }) {
  return (
    <div data-testid="upcoming-row" style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, borderTop: `1px solid ${T.grayLight}` }}>
      <span style={{ flex: "0 0 44px", display: "flex", flexDirection: "column", alignItems: "center", lineHeight: 1.1 }}>
        <b style={{ ...MONEY, fontSize: 15 }}>{row.day}</b>
        <span style={{ ...G, fontSize: 11, color: T.inkGhost }}>{row.monthShort}</span>
      </span>
      <span style={{ ...G, flex: 1, minWidth: 0, fontSize: 14, color: T.ink }}>{row.name}</span>
      <span style={{ ...MONEY, fontSize: 14, fontWeight: 600, color: T.ink, whiteSpace: "nowrap" }}>{fmt(row.value, row.currency)}</span>
    </div>
  );
}

/** Linha do celular: "1 dez" numa linha só. */
function MobileRow({ row, fmt }) {
  return (
    <div data-testid="upcoming-row" style={{ ...G, display: "flex", alignItems: "center", gap: 10, minHeight: 44, borderTop: `1px solid ${T.grayLight}`, fontSize: 14, color: T.ink }}>
      <span style={{ flex: "0 0 48px", fontSize: 12, color: T.inkLight }}>{row.day} {row.monthShort}</span>
      <span style={{ flex: 1, minWidth: 0 }}>{row.name}</span>
      <b style={{ ...MONEY, whiteSpace: "nowrap" }}>{fmt(row.value, row.currency)}</b>
    </div>
  );
}

/**
 * Card "Próximos 14 dias": as despesas recorrentes que vencem de hoje a hoje + 14 dias.
 * Sem nenhuma, o card não existe (nem espaço). Faturas não se repetem aqui.
 * TODO(#365 esqueleto): quando o padrão de carregamento do pacote 1 chegar em feat/visao-geral,
 * trocar o `null` de "carregando" pelo esqueleto com as medidas do card.
 */
export function UpcomingCard({ vm, organizationId, refreshKey = 0 }) {
  const { fmtRowAbs, baseCode, isMobile, onNav } = vm;
  const rows = useUpcomingRecurrences({ organizationId, refreshKey });
  const [expanded, setExpanded] = useState(false);
  if (!rows || rows.length === 0) return null;

  const limit = isMobile ? MOBILE_LIMIT : DESKTOP_LIMIT;
  const hidden = expanded ? 0 : Math.max(0, rows.length - limit);
  const shown = hidden > 0 ? rows.slice(0, limit) : rows;
  const totals = sumByCurrency(rows, (r) => r.value, (r) => r.currency ?? baseCode);
  totals?.sort((a, b) => (a.currency === baseCode ? -1 : b.currency === baseCode ? 1 : 0));
  const Row = isMobile ? MobileRow : DesktopRow;

  return (
    <Card
      as="section"
      aria-labelledby="upcoming-14-title"
      data-testid="upcoming-14-days"
      style={{ borderRadius: 16, boxShadow: "none", padding: isMobile ? "12px 16px 4px" : "18px 22px 8px", display: "flex", flexDirection: "column" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingBottom: isMobile ? 4 : 6 }}>
        <h2 id="upcoming-14-title" style={{ ...G, margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: T.ink }}>Próximos 14 dias</h2>
        <span data-testid="upcoming-total" style={{ ...MONEY, fontSize: isMobile ? 12 : 13, color: T.inkLight }}>{fmtTotals(totals, fmtRowAbs)}</span>
      </div>
      {shown.map((r) => (
        <Row key={r.key} row={r} fmt={fmtRowAbs} />
      ))}
      <div style={{ display: "flex", alignItems: "center", minHeight: isMobile ? 40 : 44, borderTop: `1px solid ${T.grayLight}` }}>
        {hidden > 0 ? (
          <button type="button" style={LINK} onClick={() => setExpanded(true)}>Ver mais {hidden}</button>
        ) : (
          <button type="button" style={LINK} onClick={() => onNav("recurring")}>Ver recorrências</button>
        )}
      </div>
    </Card>
  );
}
