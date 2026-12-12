import React, { useId, useRef, useState } from "react";
import { Check, ChevronRight } from "lucide-react";

import { AnchoredMenu } from "../../../components/AnchoredMenu.jsx";
import { MenuItem } from "../../../components/MenuSection.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { SORT_FAMILY, SORT_RATE } from "./listModel.js";

export const MENU_W = 300;
const SORT_MENU_W = 220;
const POPOVER_STYLE = {
  borderRadius: RADIUS.panel,
  boxShadow: T.panel,
  padding: SPACE[6],
  display: "flex",
  flexDirection: "column",
  gap: SPACE[2],
};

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
        <AnchoredMenu anchorRef={ref} width={MENU_W} onClose={() => setOpen(false)} style={POPOVER_STYLE}>
          <MenuItem label="Cadastro rápido" onSelect={() => { setOpen(false); onQuick(); }} />
          <MenuItem label="Cadastro completo" onSelect={() => { setOpen(false); onComplete(); }} />
        </AnchoredMenu>
      ) : null}
    </>
  );
}

function CreateMenuOption({ title, hint, onSelect }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: "100%",
        boxSizing: "border-box",
        minHeight: TOUCH_TARGET,
        padding: `${SPACE[10]}px ${SPACE[12]}px`,
        border: "none",
        borderRadius: RADIUS.option,
        background: hover ? T.surfaceHov : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[12],
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[2] }}>
        <span style={{ ...TYPE.rowName, color: T.ink }}>{title}</span>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost, whiteSpace: "normal" }}>{hint}</span>
      </span>
      <span aria-hidden="true" style={{ flex: "none", display: "inline-flex", alignItems: "center", color: T.inkFaint }}>
        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
      </span>
    </button>
  );
}

function SortMenuOption({ label, selected, onSelect }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...(selected ? TYPE.rowName : TYPE.rowText),
        width: "100%",
        boxSizing: "border-box",
        minHeight: TOUCH_TARGET,
        padding: `0 ${SPACE[12]}px`,
        border: "none",
        borderRadius: RADIUS.option,
        background: selected ? T.blueLight : hover ? T.surfaceHov : "transparent",
        color: selected ? T.blueDeep : T.ink,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[12],
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span>{label}</span>
      {selected ? (
        <span aria-hidden="true" style={{ flex: "none", display: "inline-flex", alignItems: "center", color: T.blue }}>
          <Check size={16} strokeWidth={2.4} aria-hidden="true" />
        </span>
      ) : null}
    </button>
  );
}

function ShortcutMenuOption({ label, tone = "default", onSelect }) {
  const [hover, setHover] = useState(false);
  const danger = tone === "danger";
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...TYPE.rowText,
        width: "100%",
        boxSizing: "border-box",
        minHeight: TOUCH_TARGET,
        padding: `${SPACE[8]}px ${SPACE[12]}px`,
        border: "none",
        borderRadius: RADIUS.option,
        background: hover ? T.surfaceHov : "transparent",
        color: danger ? T.redDeep : T.ink,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[12],
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span style={{ flex: 1, minWidth: 0, whiteSpace: "normal" }}>{label}</span>
      <span aria-hidden="true" style={{ flex: "none", display: "inline-flex", alignItems: "center", color: danger ? T.redDeep : T.inkFaint }}>
        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
      </span>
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
        <AnchoredMenu anchorRef={ref} align="left" width={SORT_MENU_W} onClose={() => setOpen(false)} aria-label="Ordenar por" style={POPOVER_STYLE}>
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
        <AnchoredMenu anchorRef={ref} align="right" width={MENU_W} scrim onClose={() => setOpen(false)} aria-label="Cadastrar dívida" style={POPOVER_STYLE}>
          <CreateMenuOption title="Cadastro rápido" hint="parcela, quantas faltam e o vencimento" onSelect={() => { setOpen(false); onQuick(); }} />
          <CreateMenuOption title="Cadastro completo" hint="valor, taxa e sistema: o Fincla calcula os juros" onSelect={() => { setOpen(false); onComplete(); }} />
        </AnchoredMenu>
      ) : null}
    </>
  );
}

/** Menu ancorado no ⋯ do topo da lista no celular (L-M12): Cadastrar, Atalhos contextuais e Ordenar por, concêntrico ao design system. */
export function MobileMoreMenuButton({ sort, onSort, onQuick, onComplete, shortcuts = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const shortcutsHeadingId = useId();
  const sortHeadingId = useId();
  const pickSort = (value) => { setOpen(false); onSort(value); };
  const runShortcut = (fn) => { setOpen(false); fn(); };
  return (
    <>
      <button ref={ref} type="button" aria-label="Mais ações de dívidas" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, flex: "none", border: 0, background: "transparent", color: T.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", touchAction: "manipulation" }}>
        {/* tokens-ok: os 3 pontos do topo nativo (22, igual ao MobileTopBar) */}
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      {open ? (
        <AnchoredMenu anchorRef={ref} align="right" width={MENU_W} scrim onClose={() => setOpen(false)} aria-label="Mais ações de dívidas" style={POPOVER_STYLE}>
          <div data-spec="L-M12" style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
            <CreateMenuOption title="Cadastro rápido" hint="parcela, quantas faltam e o vencimento" onSelect={() => { setOpen(false); onQuick(); }} />
            <CreateMenuOption title="Cadastro completo" hint="valor, taxa e sistema: o Fincla calcula os juros" onSelect={() => { setOpen(false); onComplete(); }} />
            {shortcuts.length > 0 ? (
              <>
                <div role="separator" style={{ borderTop: `1px solid ${T.grayLight}`, margin: `${SPACE[4]}px ${SPACE[8]}px` }} />
                <div role="group" aria-labelledby={shortcutsHeadingId} style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
                  <div id={shortcutsHeadingId} style={{ ...TYPE.kpiLabelMobile, color: T.inkGhost, padding: `${SPACE[4]}px ${SPACE[12]}px ${SPACE[2]}px` }}>Atalhos</div>
                  {shortcuts.map((s) => (
                    <ShortcutMenuOption key={s.key} label={s.label} tone={s.tone} onSelect={() => runShortcut(s.onRun)} />
                  ))}
                </div>
              </>
            ) : null}
            <div role="separator" style={{ borderTop: `1px solid ${T.grayLight}`, margin: `${SPACE[4]}px ${SPACE[8]}px` }} />
            <div role="group" aria-labelledby={sortHeadingId} style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
              <div id={sortHeadingId} style={{ ...TYPE.kpiLabelMobile, color: T.inkGhost, padding: `${SPACE[4]}px ${SPACE[12]}px ${SPACE[2]}px` }}>Ordenar por</div>
              <SortMenuOption label="Tipo" selected={sort === SORT_FAMILY} onSelect={() => pickSort(SORT_FAMILY)} />
              <SortMenuOption label="Mais cara primeiro" selected={sort === SORT_RATE} onSelect={() => pickSort(SORT_RATE)} />
            </div>
          </div>
        </AnchoredMenu>
      ) : null}
    </>
  );
}
