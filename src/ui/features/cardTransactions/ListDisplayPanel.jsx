import { useId, useRef } from "react";

import { AnchoredMenu } from "../../components/AnchoredMenu.jsx";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { DENSITIES } from "../transactions/listPrefs.js";

/** "Ordenar por" (D-5): as ordens que a produção já tem; `field` é o `sort_by` da API. */
export const SORT_OPTIONS = [
  { id: "date:desc", field: "date", dir: "desc", label: "Data ↓" },
  { id: "date:asc", field: "date", dir: "asc", label: "Data ↑" },
  { id: "value:desc", field: "value", dir: "desc", label: "Maior valor" },
  { id: "value:asc", field: "value", dir: "asc", label: "Menor valor" },
  { id: "description:asc", field: "description", dir: "asc", label: "Descrição A–Z" },
];

export const GROUP_DISABLED_TEXT = "Agrupar por data só vale ordenando por data";

const sectionStyle = { ...TYPE.tableHead, color: T.inkGhost, padding: `${SPACE[8]}px ${SPACE[10]}px ${SPACE[4]}px` };
const optionBase = { ...TYPE.rowText, display: "block", width: "100%", minHeight: CONTROL_H.lg, padding: `0 ${SPACE[10]}px`, border: "none", borderRadius: RADIUS.option, textAlign: "left", cursor: "pointer", background: "transparent", color: T.ink };

/**
 * EX.25: "Exibição": uma caixa só com os controles de lista que a produção já tem (ordenar, densidade, agrupamento). Cada
 * escolha vale na hora, sem "Aplicar". Quem chama guarda a escolha (`listPrefs`). `open`/`onOpenChange` deixam o "⋯" abrir a mesma caixa.
 * Computador: `AnchoredMenu` de 230. Celular (`isMobile`, FE-T08): sem botão (abre pelo "⋯", MN.02) e as mesmas opções numa `BottomSheet native` com itens de 44.
 */
export function ListDisplayPanel({ sort, density, grouped, canGroup, onSort, onDensity, onGroup, onCollapseAll, onExpandAll, open, onOpenChange, isMobile = false }) {
  const anchor = useRef(null);
  const id = useId();
  const close = () => { onOpenChange(false); anchor.current?.focus(); };
  if (isMobile) {
    if (!open) return null;
    const row = (chosen, extra) => ({ ...optionBase, minHeight: TOUCH_TARGET, padding: `0 ${SPACE[16]}px`, borderRadius: 0, borderTop: `1px solid ${T.grayLight}`, ...(chosen ? { background: T.blueLight, color: T.blue } : null), ...extra });
    return (
      <BottomSheet native title="Exibição" trapFocus onClose={() => onOpenChange(false)}>
        <div style={{ paddingBottom: SPACE[16] }}>
          <div style={{ ...sectionStyle, padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[4]}px` }}>Ordenar por</div>
          <div role="radiogroup" aria-label="Ordenar por">
            {SORT_OPTIONS.map((o) => <button key={o.id} type="button" role="radio" aria-checked={sort === o.id} onClick={() => onSort(o.id)} style={row(sort === o.id)}>{o.label}</button>)}
          </div>
          <div style={{ ...sectionStyle, padding: `${SPACE[12]}px ${SPACE[16]}px ${SPACE[4]}px` }}>Densidade</div>
          <div role="radiogroup" aria-label="Densidade">
            {Object.entries(DENSITIES).map(([key, option]) => <button key={key} type="button" role="radio" aria-checked={density === key} onClick={() => onDensity(key)} style={row(density === key)}>{option.label}</button>)}
          </div>
          <div style={{ ...sectionStyle, padding: `${SPACE[12]}px ${SPACE[16]}px ${SPACE[4]}px` }}>Agrupamento</div>
          <div role="radiogroup" aria-label="Agrupamento">
            {[[false, "Lista contínua"], [true, "Agrupar por data"]].map(([value, label]) => {
              const off = value && !canGroup;
              return <button key={label} type="button" role="radio" aria-checked={grouped === value} aria-disabled={off || undefined} onClick={() => { if (!off) onGroup(value); }} style={row(grouped === value, off ? { color: T.inkFaint, cursor: "default" } : null)}>{label}</button>;
            })}
          </div>
          {!canGroup ? <div style={{ ...TYPE.note, color: T.inkGhost, padding: `${SPACE[4]}px ${SPACE[16]}px` }}>{GROUP_DISABLED_TEXT}</div> : null}
          {grouped && canGroup ? (
            <div role="group" aria-label="Dias">
              <button type="button" onClick={onCollapseAll} style={row(false)}>Recolher todos os dias</button>
              <button type="button" onClick={onExpandAll} style={row(false)}>Expandir todos os dias</button>
            </div>
          ) : null}
        </div>
      </BottomSheet>
    );
  }
  return (
    <>
      <button ref={anchor} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => onOpenChange(!open)}
        style={{ ...TYPE.button, height: CONTROL_H.xs, padding: `0 ${SPACE[12]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink, cursor: "pointer" }}>
        Exibição
      </button>
      {open ? (
        <AnchoredMenu anchorRef={anchor} id={id} onClose={close} width={230} aria-label="Exibição da lista" style={{ borderRadius: RADIUS.panel, padding: SPACE[6] }}>
          <div style={sectionStyle}>Ordenar por</div>
          {SORT_OPTIONS.map((o) => (
            <button key={o.id} type="button" role="menuitemradio" aria-checked={sort === o.id} onClick={() => onSort(o.id)}
              style={{ ...optionBase, ...(sort === o.id ? { background: T.blueLight, color: T.blue } : null) }}>{o.label}</button>
          ))}
          <div style={sectionStyle}>Densidade</div>
          <div style={{ display: "flex", gap: SPACE[4], padding: `0 ${SPACE[4]}px ${SPACE[4]}px` }}>
            {Object.entries(DENSITIES).map(([key, option]) => (
              <button key={key} type="button" role="menuitemradio" aria-checked={density === key} onClick={() => onDensity(key)}
                style={{ ...TYPE.chipLabel, flex: 1, minHeight: CONTROL_H.lg, border: `1px solid ${density === key ? T.ink : T.border}`, borderRadius: RADIUS.option, background: density === key ? T.ink : T.surface, color: density === key ? T.surface : T.ink, cursor: "pointer", whiteSpace: "nowrap" }}>
                {option.label}
              </button>
            ))}
          </div>
          <div style={sectionStyle}>Agrupamento</div>
          {[[false, "Lista contínua"], [true, "Agrupar por data"]].map(([value, label]) => {
            const off = value && !canGroup;
            return (
              <button key={label} type="button" role="menuitemradio" aria-checked={grouped === value} disabled={off} title={off ? GROUP_DISABLED_TEXT : undefined}
                onClick={() => onGroup(value)} style={{ ...optionBase, ...(grouped === value ? { background: T.blueLight, color: T.blue } : null), ...(off ? { color: T.inkFaint, cursor: "default" } : null) }}>{label}</button>
            );
          })}
          {!canGroup ? <div style={{ ...TYPE.note, color: T.inkGhost, padding: `0 ${SPACE[10]}px ${SPACE[4]}px` }}>{GROUP_DISABLED_TEXT}</div> : null}
          {grouped && canGroup ? (
            <div role="group" aria-label="Dias" style={{ borderTop: `1px solid ${T.grayLight}`, marginTop: SPACE[4], paddingTop: SPACE[4] }}>
              <button type="button" role="menuitem" onClick={onCollapseAll} style={optionBase}>Recolher todos os dias</button>
              <button type="button" role="menuitem" onClick={onExpandAll} style={optionBase}>Expandir todos os dias</button>
            </div>
          ) : null}
        </AnchoredMenu>
      ) : null}
    </>
  );
}
