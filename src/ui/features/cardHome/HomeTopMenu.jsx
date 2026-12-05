import React from "react";

import { T, TOUCH_TARGET } from "../../tokens";
import { CardContextMenu } from "../cards/ui/CardContextMenu.jsx";
import { cardTitle } from "../cards/model/cardLabels.js";
import { monthName } from "../cards/model/format.js";
import { ExportPanel } from "../export/ExportPanel.jsx";
import { cardExportName } from "../export/invoiceExport.js";
import { filePrefixOf } from "../export/exportRequest.js";
import { useExportSummary } from "../export/useExportSummary.js";

/** Nome acessível do "⋯" do topo da tela inicial (celular). */
export const HOME_MENU_LABEL = "Mais ações de Cartões";

/**
 * Itens do "⋯" do topo de Cartões, no formato de `CardContextMenu` (seções com título). Seção do cartão em foco:
 * "Ver fatura de {mês}" (sem fatura em foco, "Ver faturas") e "Ajustes do cartão ›"; seção "Cartões": adicionar, ver todos
 * (2+ cartões) e arquivados (n > 0). `null` sem cartão em foco (tela vazia: sem "⋯").
 */
export function homeMenuSections({ card, focus, activeCount, archivedCount }) {
  if (!card) return null;
  const focusItems = [
    { id: "view-invoice", label: focus ? `Ver fatura de ${monthName(focus.month)}` : "Ver faturas" },
    { id: "settings", label: "Ajustes do cartão", next: "settings" },
  ];
  const cardsItems = [{ id: "add-card", label: "Adicionar cartão" }];
  if (activeCount >= 2) cardsItems.push({ id: "see-all", label: `Ver todos os cartões (${activeCount})` });
  if (archivedCount > 0) cardsItems.push({ id: "archived", label: `Cartões arquivados (${archivedCount})` });
  return [
    { title: cardTitle(card), items: focusItems },
    { title: "Cartões", items: cardsItems },
  ];
}

/** O "⋯" de 44×44 da linha do título de Cartões no celular; abre o menu FC.15 ancorado nele. */
export function HomeTopMenuButton({ sections, card, onSelect, onOpenSettings }) {
  const [open, setOpen] = React.useState(false);
  const anchorRef = React.useRef(null);
  if (!sections) return null;
  return (
    <>
      <button ref={anchorRef} type="button" aria-label={HOME_MENU_LABEL} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(true)}
        style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, flex: "none", border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", touchAction: "manipulation" }}>
        {/* tokens-ok: os 3 pontos do topo nativo (22, igual ao MobileTopBar) */}
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? <CardContextMenu sections={sections} tabLabel="Cartões" anchorRef={anchorRef} isMobile card={card} onSelect={(item) => onSelect(item.id)} onOpenSettings={onOpenSettings} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** "Exportar lançamentos do cartão" a partir da tela inicial (mesmo painel da moldura do cartão). */
export function HomeCardExport({ card, organizationId, onClose }) {
  const params = { organization_id: organizationId, credit_card_id: card.id };
  const summary = useExportSummary(params);
  const name = cardExportName(card);
  return <ExportPanel title={`${name} · Lançamentos do cartão`} filePrefix={filePrefixOf("cartao", name)} filtersText={[`Cartão: ${cardTitle(card)}`]} filterParams={params} summary={summary.data} summaryError={summary.error} onClose={onClose} />;
}
