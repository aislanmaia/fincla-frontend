import { useRef, useState } from "react";
import { Btn } from "../../components/primitives.jsx";
import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { CardContextMenu } from "../cards/ui/CardContextMenu.jsx";
import { cardLine, cardTitle } from "../cards/model/cardLabels.js";
import { SkelText } from "../../components/Skeleton.jsx";
import { TAB_LABELS } from "./CardTabs.jsx";

/**
 * MC.05–MC.07: nome (h1), linha de dados (MC.06) e o "⋯" da aba (MC.07). O menu é o que a aba aberta registrou
 * (`CardTabMenuContext`): sem registro o botão fica desabilitado, nunca com os itens de outra aba.
 */
export function CardDetailHeader({ card, archived, currentInvoice, tab, menu, settings, onOpenSettings, onSeeRule, loading = false, isMobile = false }) {
  const anchorRef = useRef(null);
  const [open, setOpen] = useState(false);
  if (loading || !card) {
    return (
      <header data-testid="card-header-skeleton" style={{ display: "flex", alignItems: "baseline", gap: SPACE[16] }}>
        <SkelText sample="Principal ••4821" style={{ ...TYPE.screenTitle }} as="h1" />
        <SkelText sample="Mastercard · fecha dia 30 · vence dia 7 · limite R$ 8.000,00" style={{ ...TYPE.rowText }} />
      </header>
    );
  }
  const line = cardLine(card, { currentInvoice });
  const mine = menu && menu.tab === tab ? menu : null;
  if (isMobile) {
    // Celular (SH.05–SH.09): o nome e o "⋯" moram no topo nativo; sobra só o aviso de regra futura e a etiqueta de arquivado.
    if (!line.futureRule && !archived) return null;
    return (
      <header data-testid="card-mobile-notice" style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap" }}>
        {archived ? <span style={{ ...TYPE.stateTag, color: T.inkMid, background: T.grayLight, padding: "3px 10px", borderRadius: 999 }}>Arquivado</span> : null}{/* tokens-ok: etiqueta "Arquivado" (api#590) */}
        {line.futureRule ? (
          <p style={{ ...TYPE.rowMeta, color: T.inkLight, margin: 0, flex: 1, minWidth: 0 }}>
            {line.futureRule.replace(/ Ver$/, "")} <button type="button" onClick={onSeeRule} style={{ ...TYPE.rowMeta, color: T.blue, background: "none", border: "none", padding: 0, minHeight: 44, cursor: "pointer" }}>Ver</button>
          </p>
        ) : null}
      </header>
    );
  }
  return (
    <header style={{ display: "flex", alignItems: "baseline", gap: SPACE[16], flexWrap: "wrap" }}>
      <h1 style={{ ...TYPE.screenTitle, margin: 0, color: T.ink }}>{cardTitle(card)}</h1>
      {archived ? <span style={{ ...TYPE.stateTag, color: T.inkMid, background: T.grayLight, padding: "3px 10px", borderRadius: 999 }}>Arquivado</span> : null}{/* tokens-ok: etiqueta "Arquivado" (api#590) */}
      <p style={{ ...TYPE.rowText, color: T.inkLight, margin: 0, flex: 1, minWidth: 0 }}>
        {line.text}
        {line.futureRule ? <> {line.futureRule.replace(/ Ver$/, "")} <button type="button" onClick={onSeeRule} style={{ ...TYPE.rowText, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>Ver</button></> : null}
      </p>
      <Btn ref={anchorRef} variant="secondary" size="md" aria-label={`Mais ações: ${TAB_LABELS[tab]}`} aria-haspopup="menu" aria-expanded={open} disabled={!mine} onClick={() => setOpen(true)}>
        <span aria-hidden="true">⋯</span>
      </Btn>
      {open && mine ? (
        <CardContextMenu sections={mine.sections} tabLabel={TAB_LABELS[tab]} anchorRef={anchorRef} isMobile={isMobile} card={card} settings={settings} onOpenSettings={onOpenSettings}
          onSelect={mine.onSelect} onClose={() => setOpen(false)} />
      ) : null}
    </header>
  );
}
