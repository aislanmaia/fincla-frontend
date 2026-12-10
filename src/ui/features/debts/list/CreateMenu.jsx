import React, { useRef, useState } from "react";

import { AnchoredMenu } from "../../../components/AnchoredMenu.jsx";
import { MenuItem, MenuSection } from "../../../components/MenuSection.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { SORT_FAMILY, SORT_RATE } from "./listModel.js";

const MENU_W = 300;
const SORT_MENU_W = 220;

/** “+ Cadastrar dívida” (L2): menu com os dois cadastros (computador). */
export function CreateMenuButton({ onQuick, onComplete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <span ref={ref} data-spec="L2" style={{ display: "inline-flex" }}>
        <Btn variant="dark" size="lg" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>+ Cadastrar dívida</Btn>
      </span>
      {open ? (
        <AnchoredMenu anchorRef={ref} width={MENU_W} onClose={() => setOpen(false)} style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[4] }}>
          <MenuItem label="Cadastro rápido" onSelect={() => { setOpen(false); onQuick(); }} />
          <MenuItem label="Cadastro completo" onSelect={() => { setOpen(false); onComplete(); }} />
        </AnchoredMenu>
      ) : null}
    </>
  );
}

const createRowLabel = (title, hint) => (
  <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], width: "100%", padding: `${SPACE[10]}px 0` }}>
    <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[2], minWidth: 0 }}>
      <span>{title}</span>
      <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{hint}</span>
    </span>
    <span aria-hidden="true" style={{ ...TYPE.rowName, color: T.inkGhost, flex: "none" }}>›</span>
  </span>
);

function SortMenuOption({ label, selected, mobileSection = false, onSelect }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onSelect}
      style={{
        ...TYPE.rowTextSheet,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[8],
        width: "100%",
        minHeight: TOUCH_TARGET,
        boxSizing: "border-box",
        padding: mobileSection ? `0 ${SPACE[14]}px` : `0 ${SPACE[12]}px`,
        border: "none",
        ...(mobileSection ? { borderTop: `1px solid ${T.grayLight}` } : null),
        borderRadius: mobileSection ? 0 : RADIUS.option,
        background: "transparent",
        color: T.ink,
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span style={{ fontWeight: selected ? TYPE.rowName.fontWeight : TYPE.rowTextSheet.fontWeight }}>{label}</span>
      {selected ? <span aria-hidden="true" style={{ ...TYPE.rowName, color: T.blue, flex: "none" }}>✓</span> : null}
    </button>
  );
}

/** Seletor de ordem ancorado em “Ordenar por Tipo ▾” no celular. */
export function MobileSortMenuButton({ sort, onSort }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const pick = (value) => { setOpen(false); onSort(value); };
  return (
    <>
      <button ref={ref} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ ...TYPE.support, color: T.inkLight, border: 0, background: "transparent", padding: 0, minHeight: TOUCH_TARGET, cursor: "pointer" }}>
        {"Ordenar por "}<strong style={{ ...TYPE.supportStrong, color: T.ink }}>{`${sort === SORT_RATE ? "Mais cara primeiro" : "Tipo"} ▾`}</strong>
      </button>
      {open ? (
        <AnchoredMenu anchorRef={ref} align="left" width={SORT_MENU_W} onClose={() => setOpen(false)} aria-label="Ordenar por"
          style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[4] }}>
          <SortMenuOption label="Tipo" selected={sort === SORT_FAMILY} onSelect={() => pick(SORT_FAMILY)} />
          <SortMenuOption label="Mais cara primeiro" selected={sort === SORT_RATE} onSelect={() => pick(SORT_RATE)} />
        </AnchoredMenu>
      ) : null}
    </>
  );
}

/** Menu ancorado em “+ Cadastrar dívida” no celular. */
export function MobileCreateMenuButton({ onQuick, onComplete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <button ref={ref} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ ...TYPE.rowName, color: T.blue, border: 0, background: "transparent", padding: 0, minHeight: TOUCH_TARGET, cursor: "pointer" }}>+ Cadastrar dívida</button>
      {open ? (
        <AnchoredMenu anchorRef={ref} align="right" width={MENU_W} scrim onClose={() => setOpen(false)} aria-label="Cadastrar dívida"
          style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, border: "none", overflow: "hidden" }}>
          <MenuSection title="Cadastrar dívida" mobile>
            <MenuItem mobile label={createRowLabel("Cadastro rápido", "parcela, quantas faltam e o vencimento")} onSelect={() => { setOpen(false); onQuick(); }} />
            <MenuItem mobile label={createRowLabel("Cadastro completo", "valor, taxa e sistema: o Fincla calcula os juros")} onSelect={() => { setOpen(false); onComplete(); }} />
          </MenuSection>
        </AnchoredMenu>
      ) : null}
    </>
  );
}

/** Menu ancorado no ⋯ do topo da lista no celular (L-M12): Cadastrar dívida e Ordenar por, no mesmo molde de Cartões. */
export function MobileMoreMenuButton({ sort, onSort, onQuick, onComplete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const pickSort = (value) => { setOpen(false); onSort(value); };
  return (
    <>
      <button ref={ref} type="button" aria-label="Mais ações de dívidas" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, flex: "none", border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", touchAction: "manipulation" }}>
        {/* tokens-ok: os 3 pontos do topo nativo (22, igual ao MobileTopBar) */}
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? (
        <AnchoredMenu anchorRef={ref} align="right" width={MENU_W} scrim onClose={() => setOpen(false)} aria-label="Mais ações de dívidas"
          style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, border: "none", overflow: "hidden" }}>
          <div data-spec="L-M12">
            <MenuSection title="Cadastrar dívida" mobile>
              <MenuItem mobile label={createRowLabel("Cadastro rápido", "parcela, quantas faltam e o vencimento")} onSelect={() => { setOpen(false); onQuick(); }} />
              <MenuItem mobile label={createRowLabel("Cadastro completo", "valor, taxa e sistema: o Fincla calcula os juros")} onSelect={() => { setOpen(false); onComplete(); }} />
            </MenuSection>
            <div role="separator" style={{ height: SPACE[8], background: T.grayLight }} />
            <MenuSection title="Ordenar por" mobile>
              <SortMenuOption mobileSection label="Tipo" selected={sort === SORT_FAMILY} onSelect={() => pickSort(SORT_FAMILY)} />
              <SortMenuOption mobileSection label="Mais cara primeiro" selected={sort === SORT_RATE} onSelect={() => pickSort(SORT_RATE)} />
            </MenuSection>
          </div>
        </AnchoredMenu>
      ) : null}
    </>
  );
}
