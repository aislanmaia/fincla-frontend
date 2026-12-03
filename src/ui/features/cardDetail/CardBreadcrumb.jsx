import { RADIUS, SIZE, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { cardTitle } from "../cards/model/cardLabels.js";

/** MC.01–MC.04: "Cartões › ■ {nome}". Some abaixo de 768 (o celular tem o topo próprio, T06). */
export function CardBreadcrumb({ card, onBack }) {
  return (
    <nav aria-label="Você está em" style={{ display: "flex", alignItems: "center", gap: SPACE[8], minWidth: 0 }}>
      <button type="button" onClick={onBack} style={{ ...TYPE.rowText, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}
        onMouseEnter={(e) => { e.currentTarget.style.color = T.blueDeep; e.currentTarget.style.textDecoration = "underline"; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = T.blue; e.currentTarget.style.textDecoration = "none"; }}>Cartões</button>
      <span aria-hidden="true" style={{ ...TYPE.rowText, color: T.inkLight }}>›</span>
      {card ? (
        <span aria-current="page" style={{ ...TYPE.rowName, color: T.ink, display: "inline-flex", alignItems: "center", minWidth: 0 }}>
          <span aria-hidden="true" style={{ width: SIZE.swatchLg, height: SIZE.swatchLg, borderRadius: RADIUS.swatch, background: card.color ?? T.categoryNeutral, marginRight: SPACE[10], flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cardTitle(card)}</span>
        </span>
      ) : null}
    </nav>
  );
}
