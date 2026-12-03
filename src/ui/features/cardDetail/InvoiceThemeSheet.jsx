import { useEffect, useRef } from "react";

import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { THEME_NAMES } from "./InvoiceSummaryRows.jsx";

/**
 * FC.14: a folha de um tema do resumo (celular). Casco `BottomSheet native` de meia altura: título = nome do tema, "Fechar", subtítulo
 * "Fatura de {mês} · R$ {total}"; o conteúdo são os blocos do computador do tema (FC.14a–FC.14f), numa coluna de lados 16.
 * O foco entra na folha e, ao fechar, volta à linha que a abriu.
 */
export function InvoiceThemeSheet({ themeId, subtitle, onClose, children }) {
  const startRef = useRef(null);
  // O BottomSheet foca o 1º elemento focável do corpo (uma barra da Evolução); o foco inicial é a própria folha, fora da ordem do Tab.
  useEffect(() => {
    const id = requestAnimationFrame(() => startRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <BottomSheet native title={THEME_NAMES[themeId]} subtitle={subtitle} sheetHeight="520px" trapFocus testIdPrefix="theme-sheet" onClose={onClose}>
      <div data-testid={`theme-sheet-${themeId}`} ref={startRef} tabIndex={-1} aria-label={THEME_NAMES[themeId]} style={{ outline: "none",  display: "flex", flexDirection: "column", gap: SPACE[16], padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px`, minWidth: 0 }}>
        {children}
      </div>
    </BottomSheet>
  );
}

/** Link de texto do fim das folhas ("Ver esses lançamentos no Extrato ›", "Ver em Compromissos ›"): alvo de 44. */
export function SheetLink({ children, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ ...TYPE.link, color: T.blue, background: "none", border: "none", padding: 0, minHeight: 44, textAlign: "left", cursor: "pointer", alignSelf: "flex-start" }}>
      {children}
    </button>
  );
}
