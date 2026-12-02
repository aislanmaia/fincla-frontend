import React from "react";

import { AnchoredMenu } from "../../../components/AnchoredMenu.jsx";
import { MenuItem, MenuSection } from "../../../components/MenuSection.jsx";
import { SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { MENU_WIDTH, SettingsMenuItems, menuBoxStyle, settingsLabel } from "./CardSettingsSheet.jsx";

const Chevron = () => <span aria-hidden="true" style={{ color: T.inkFaint, fontSize: 18, lineHeight: 1 }}>›</span>;
const Divider = ({ mobile }) => (mobile
  ? <div role="separator" style={{ height: SPACE[8], background: T.grayLight }} />
  : <div role="separator" style={{ height: 1, background: T.grayLight, margin: `${SPACE[4]}px 0` }} />);

/** "‹ Ajustes do cartão" da 2ª página (só quando vem do "⋯" de uma aba): `TYPE.rowName`, `T.blue`, alvo 44. */
function BackItem({ onSelect }) {
  return (
    <button type="button" role="menuitem" onClick={onSelect}
      style={{ ...TYPE.rowName, display: "flex", alignItems: "center", width: "100%", minHeight: TOUCH_TARGET, boxSizing: "border-box", padding: `0 ${SPACE[14]}px`, border: "none", background: "transparent", color: T.blue, textAlign: "left", cursor: "pointer" }}>
      ‹ Ajustes do cartão
    </button>
  );
}

/**
 * Caixa dos menus "⋯" (JN.20 no computador, FC.15 no celular): `sections` vêm de `invoiceMenuItems` / `ledgerMenuItems` /
 * `commitmentsMenuItems`. Item com `next: "settings"` ("Ajustes do cartão ›"): no computador troca para a 2ª página
 * (AJ.01, com "‹" quando `from="tab"`); no celular chama `onOpenSettings` e fecha, e a tela sobe a folha.
 * Escolher qualquer item chama `item.onSelect` (ou `onSelect(item)`) e fecha. Teclado e foco são do `AnchoredMenu`.
 */
export function CardContextMenu({ sections, tabLabel, anchorRef, isMobile = false, onClose, onSelect, page: initialPage = 1, from = "tab", card, settings = {}, onOpenSettings }) {
  const [page, setPage] = React.useState(initialPage);
  const menuRef = React.useRef(null);
  const changed = React.useRef(false);
  React.useEffect(() => {
    if (!changed.current) { changed.current = true; return; }
    menuRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
  }, [page]);

  const pick = (item) => {
    if (item.next === "settings") {
      if (isMobile) { onOpenSettings?.(); onClose(); } else setPage(2);
      return;
    }
    (item.onSelect ?? onSelect)?.(item);
    onClose();
  };

  if (page === 2 && !isMobile) {
    const name = settingsLabel(card);
    return (
      <AnchoredMenu anchorRef={anchorRef} onClose={onClose} width={MENU_WIDTH} menuRef={menuRef} aria-label={name} style={menuBoxStyle(false)}>
        {from === "tab" ? <BackItem onSelect={() => setPage(1)} /> : null}
        <SettingsMenuItems card={card} archived={settings.archived} handlers={settings} onDone={onClose} />
      </AnchoredMenu>
    );
  }

  return (
    <AnchoredMenu anchorRef={anchorRef} onClose={onClose} width={MENU_WIDTH} scrim={isMobile} menuRef={menuRef} aria-label={`Mais ações: ${tabLabel}`} style={menuBoxStyle(isMobile)}>
      {sections.map((section, index) => {
        const items = section.items.map((item) => (
          <MenuItem key={item.id ?? item.label} mobile={isMobile} tone={item.tone === "danger" ? "danger" : "default"}
            label={item.next ? <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], width: "100%" }}>{item.label}<Chevron /></span> : item.label}
            onSelect={() => pick(item)} />
        ));
        return (
          <React.Fragment key={section.title ?? `s${index}`}>
            {index > 0 ? <Divider mobile={isMobile} /> : null}
            {section.title
              ? <MenuSection title={section.title} mobile={isMobile}>{items}</MenuSection>
              : <div role="group" style={{ display: "flex", flexDirection: "column", gap: isMobile ? 0 : SPACE[2] }}>{items}</div>}
          </React.Fragment>
        );
      })}
    </AnchoredMenu>
  );
}
