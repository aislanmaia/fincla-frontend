import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { AnchoredMenu } from "../../../components/AnchoredMenu.jsx";
import { MenuItem } from "../../../components/MenuSection.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { cardTitle } from "../model/cardLabels.js";
import { cardSettingsItems } from "../model/menus.js";

/** Caixa dos menus "⋯" do computador (JN.20): 300, pad 8, `RADIUS.panel`, sombra `T.panel`. No celular (FC.15) sem pad nem borda. */
export const MENU_WIDTH = 300;
export const menuBoxStyle = (isMobile) => (isMobile
  ? { borderRadius: RADIUS.panel, boxShadow: T.panel, border: "none", overflow: "hidden" }
  : { borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[8] });

const HANDLER_OF = { edit: "onEdit", limit: "onLimit", notes: "onNotes", export: "onExport", archive: "onArchive", unarchive: "onUnarchive" };
// tokens-ok: o "›" da prancha é 18 com linha 1 (AJ.01), sem token de tipo para isso
export const Chevron = () => <span aria-hidden="true" style={{ color: T.inkFaint, fontSize: 18, lineHeight: 1 }}>›</span>;
const withChevron = (label) => <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], width: "100%" }}>{label}<Chevron /></span>;

/** Nome acessível de AJ.01: "Ajustes do cartão {nome}". */
export const settingsLabel = (card) => `Ajustes do cartão ${cardTitle(card)}`;

/** Os itens de AJ.01 como `menuitem`s da caixa do computador (a 2ª página do `CardContextMenu` e o TI.40a). */
export function SettingsMenuItems({ card, archived = false, handlers, onDone }) {
  const { items } = cardSettingsItems({ card, archived });
  return items.map((item) => (
    <MenuItem key={item.id} label={withChevron(item.label)} tone={item.tone === "danger" ? "danger" : "default"}
      onSelect={() => { handlers[HANDLER_OF[item.id]]?.(); onDone?.(); }} />
  ));
}

/**
 * AJ.01 "Ajustes do cartão". Celular: folha `BottomSheet native` de 430, linhas de 52 com "›". Computador (aberto pelo
 * TI.40a, sem "‹"): caixa de 300 ancorada ao "⋯". Quando vem do "⋯" de uma aba, o computador usa a 2ª página do
 * `CardContextMenu`, que reaproveita `SettingsMenuItems`. Escolher um item chama o handler e fecha.
 * Arquivado: só "Exportar lançamentos do cartão" e "Desarquivar".
 */
export function CardSettingsSheet({ card, archived = false, isMobile = false, anchorRef = null, onEdit, onLimit, onNotes, onExport, onArchive, onUnarchive, onClose }) {
  const handlers = { onEdit, onLimit, onNotes, onExport, onArchive, onUnarchive };
  const settings = cardSettingsItems({ card, archived });
  const name = settingsLabel(card);
  if (!isMobile) {
    return (
      <AnchoredMenu anchorRef={anchorRef} onClose={onClose} width={MENU_WIDTH} aria-label={name} style={menuBoxStyle(false)}>
        <SettingsMenuItems card={card} archived={archived} handlers={handlers} onDone={onClose} />
      </AnchoredMenu>
    );
  }
  return (
    <BottomSheet native title={settings.title} ariaLabel={name} subtitle={settings.subtitle} sheetHeight="430px" trapFocus onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px`, gap: SPACE[4] }}>
        {settings.items.map((item) => (
          <button key={item.id} type="button"
            onClick={() => { handlers[HANDLER_OF[item.id]]?.(); onClose?.(); }}
            style={{
              ...TYPE.rowText, display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], width: "100%",
              minHeight: 53, boxSizing: "border-box", padding: `0 ${SPACE[4]}px`, background: "transparent", border: "none",
              borderTop: `1px solid ${T.grayLight}`, color: item.tone === "danger" ? T.redDeep : T.ink, textAlign: "left", cursor: "pointer",
              touchAction: "manipulation", minWidth: TOUCH_TARGET, // tokens-ok: alvo mínimo de toque
            }}>
            <span>{item.label}</span><Chevron />
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}
