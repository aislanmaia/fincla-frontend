import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { useFocusTrap } from "../../../components/useFocusTrap.js";
import { RADIUS, SIZE, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { ClientAccountStrip } from "../../clientView/ClientAccountStrip.jsx";

/**
 * Casco das janelas de ação de cartão (JN.17): no computador, caixa central `T.surface` com borda `T.border`, sombra `T.drawer`,
 * véu `T.scrim`, `RADIUS.modal`, pad 20/24 e gap 14; no celular, folha `BottomSheet native` (FC.22/JN.23). Mostra a faixa do cliente
 * (R11) porque toda janela daqui escreve. Esc e o véu fecham, a menos que `busy`. `wide` usa `SIZE.dialogWide` (mover, JN.19).
 */
export function ActionDialogShell({ title, ariaLabel = title, subtitle = null, isMobile = false, wide = false, busy = false, onClose, children }) {
  const ref = useRef(null);
  useFocusTrap(ref, !isMobile);
  useEffect(() => {
    if (isMobile) return undefined;
    ref.current?.focus();
    const onKey = (event) => { if (event.key === "Escape" && !busy) onClose?.(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isMobile, busy, onClose]);

  if (isMobile) {
    return (
      <BottomSheet native trapFocus writes="change" title={title} ariaLabel={ariaLabel} subtitle={subtitle} dismissible={!busy} onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12], padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` }}>{children}</div>
      </BottomSheet>
    );
  }
  return createPortal(
    <div onClick={() => { if (!busy) onClose?.(); }} style={{ position: "fixed", inset: 0, zIndex: 400, background: T.scrim, display: "flex", alignItems: "center", justifyContent: "center", padding: SPACE[16] }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={ariaLabel} tabIndex={-1} onClick={(event) => event.stopPropagation()}
        style={{ background: T.surface, border: `1px solid ${T.border}`, boxShadow: T.drawer, borderRadius: RADIUS.modal, width: wide ? SIZE.dialogWide : SIZE.dialog, maxWidth: "100%", maxHeight: "100%", overflowY: "auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: SPACE[14], padding: `${SPACE[20]}px ${SPACE[24]}px`, outline: "none" }}>
        <h2 style={{ ...TYPE.drawerTitle, margin: 0, color: T.ink }}>{title}</h2>
        <ClientAccountStrip isMobile={false} style={{ width: "auto", margin: `0 -${SPACE[24]}px`, flexShrink: 0 }} />
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * JN.24 "Confirmar exclusão com fatura paga" (T3, N36a): título "Excluir {compra}?", as linhas de efeito de cada fatura paga afetada
 * (`paidInvoiceEffects`, na ordem) e "Cancelar" · "Excluir a compra" (`T.redDeep`/branco). Só abre quando alguma parcela a excluir está
 * em fatura paga; sem fatura paga a exclusão é direta, com Desfazer. Celular: folha nativa (casco JN.17). `busy` espera; `error` fica na janela.
 */
export function PaidEffectDialog({ title, effects, isMobile = false, busy = false, error = null, confirmLabel = "Excluir a compra", onConfirm, onClose }) {
  return (
    <ActionDialogShell title={title} isMobile={isMobile} busy={busy} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        {(effects ?? []).flatMap((effect) => effect.lines.map((line, index) => (
          <div key={`${effect.key}-${index}`} data-testid="paid-effect-line" style={{ ...TYPE.rowText, color: T.inkMid }}>{line}</div>
        )))}
      </div>
      {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{error}</div> : null}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: SPACE[8] }}>
        {isMobile ? null : <Btn variant="secondary" size="lg" disabled={busy} onClick={onClose}>Cancelar</Btn>}
        <Btn variant="red" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={busy} onClick={onConfirm} style={{ background: T.redDeep, borderColor: T.redDeep }}>
          {busy ? "Excluindo…" : confirmLabel}
        </Btn>
      </div>
    </ActionDialogShell>
  );
}
