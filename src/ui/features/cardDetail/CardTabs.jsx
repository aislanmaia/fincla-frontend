import { useRef } from "react";

import { CONTROL_H, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SegmentedControl } from "../../components/SegmentedControl.jsx";

export const TAB_LABELS = { invoices: "Faturas", ledger: "Extrato", commitments: "Compromissos" };
const ORDER = ["invoices", "ledger", "commitments"];

/** MC.08–MC.10: o trilho das abas (`role=tablist`). ←/→ trocam de aba; trocar de aba é trocar de rota (`onSelect`). */
export function CardTabs({ tab, onSelect, isMobile = false }) {
  const refs = useRef({});
  if (isMobile) {
    // MC.11: segmentado de 44, grade 0.8fr 0.8fr 1.2fr, abaixo do topo.
    return <SegmentedControl role="tablist" size="mobile" ariaLabel="Abas do cartão" columns="0.8fr 0.8fr 1.2fr" value={tab} onChange={onSelect} options={ORDER.map((id) => ({ value: id, label: TAB_LABELS[id] }))} />;
  }
  const move = (event) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = ORDER[(ORDER.indexOf(tab) + step + ORDER.length) % ORDER.length];
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label="Abas do cartão" onKeyDown={move} style={{ display: "flex", gap: SPACE[4], borderBottom: `1px solid ${T.border}` }}>
      {ORDER.map((id) => {
        const on = id === tab;
        return (
          <button key={id} ref={(el) => { refs.current[id] = el; }} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onSelect(id)}
            style={{ ...(on ? TYPE.rowName : TYPE.tab), height: CONTROL_H.md, padding: `0 ${SPACE[14]}px`, background: "none", border: "none", borderBottom: `2px solid ${on ? T.ink : "transparent"}`, marginBottom: -1, color: on ? T.ink : T.inkLight, cursor: "pointer" }}>{/* tokens-ok: marginBottom -1 sobrepõe a linha da aba à borda do tablist */}
            {TAB_LABELS[id]}
          </button>
        );
      })}
    </div>
  );
}
