import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { useFocusTrap } from "../../../components/useFocusTrap.js";
import { RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { ClientAccountStrip } from "../../clientView/ClientAccountStrip.jsx";
import { cardTitle } from "../../cards/model/cardLabels.js";
import { fmtCents, monthName, plural } from "../../cards/model/format.js";

const CONFIRM_WIDTH = 448; // tokens-ok: TI.101/TI.106 pedem largura 448 (prancha 400); não há token

/**
 * Casco dos dois modais de confirmação do cartão (TI.101, TI.106): caixa central `T.surface` com borda `T.border`, sombra `T.drawer`,
 * véu `T.scrim`, `RADIUS.modal`, pad 24 e gap 14; no celular, folha `BottomSheet native`. Mostra a faixa do cliente (R11): ambos escrevem.
 * Esc e o véu fecham, a menos que `busy`. `role` é "alertdialog" no excluir (confirmação destrutiva). Também usado por `DeleteCardDialog`.
 */
export function ConfirmShell({ title, role = "dialog", isMobile = false, busy = false, onClose, children }) {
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
      <BottomSheet native trapFocus writes="change" role={role} title={title} ariaLabel={title} dismissible={!busy} onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[12], padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` }}>{children}</div>
      </BottomSheet>
    );
  }
  return createPortal(
    <div onClick={() => { if (!busy) onClose?.(); }} style={{ position: "fixed", inset: 0, zIndex: 400, background: T.scrim, display: "flex", alignItems: "center", justifyContent: "center", padding: SPACE[16] }}>
      <div ref={ref} role={role} aria-modal="true" aria-label={title} tabIndex={-1} onClick={(event) => event.stopPropagation()}
        style={{ background: T.surface, border: `1px solid ${T.border}`, boxShadow: T.drawer, borderRadius: RADIUS.modal, width: CONFIRM_WIDTH, maxWidth: "100%", maxHeight: "100%", overflowY: "auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: SPACE[14], padding: SPACE[24], outline: "none" }}>
        <h2 style={{ ...TYPE.drawerTitle, margin: 0, color: T.ink }}>{title}</h2>
        <ClientAccountStrip isMobile={false} style={{ width: "auto", margin: `0 -${SPACE[24]}px`, flexShrink: 0 }} />
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Um número de contagem inteiro e não negativo, ou `null`: ausente, vazio ou texto nunca viram 0 (`Number(null)` seria 0). */
const toCount = (value) => {
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
};
const readCounts = (data) => {
  const invoices = toCount(data?.invoices_count);
  const purchases = toCount(data?.purchases_count);
  return invoices == null || purchases == null ? false : { invoices, purchases };
};

/**
 * Contagens do cartão (`GET /credit-cards/{id}/counts`, D93) lidas por `loadCounts()` (injetada: o host liga o hook do P-F2).
 * `null` enquanto chegam (esqueleto) e `false` se falharam (frase sem números, §5); nunca vira 0 por falta de resposta.
 */
export function useCounts(loadCounts) {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    let live = true;
    let started;
    try { started = Promise.resolve(loadCounts?.()); } catch (error) { started = Promise.reject(error); }
    started.then(
      (data) => { if (live) setCounts(readCounts(data)); },
      () => { if (live) setCounts(false); },
    );
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return counts;
}

/** Executa `onConfirm()`; o botão desabilitado (`busy`) impede o segundo pedido; `{ ok: true }` fecha, `{ ok: false, message? }` deixa a janela aberta com a mensagem. */
export function useConfirm(onConfirm, onClose, failText) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async () => {
    setBusy(true); setError(null);
    let result;
    try { result = await onConfirm(); } catch { result = { ok: false }; }
    if (result?.ok) { setBusy(false); onClose?.(); return; }
    setBusy(false); setError(result?.message ?? failText);
  };
  return { busy, error, run };
}

const bold = (text) => <b style={{ ...TYPE.rowName, color: T.ink }}>{text}</b>;
const SKELETON = <span aria-hidden="true" style={{ display: "inline-block", width: SPACE[28], height: SPACE[12], verticalAlign: "middle", background: T.grayLight, borderRadius: RADIUS.swatch }} />;

/**
 * "Arquivar {cartão}?" (TI.101, TI.102, D93). `loadCounts` traz as faturas e compras reais; `pendingInvoice` ({ month, totalCents }) é a fatura
 * aberta ou vencida que o cartão ainda tem, calculada pelo host da tela que abre o diálogo (não por aqui): o aviso só informa, o botão continua. `onConfirm()` faz o PATCH {archived:true} e o aviso
 * "{cartão} arquivado" com Desfazer (quem chama; `useCardArchive`, P-F2) e devolve `{ ok }`.
 */
export function ArchiveCardDialog({ card, loadCounts, pendingInvoice = null, isMobile = false, onConfirm, onClose }) {
  const counts = useCounts(loadCounts);
  const { busy, error, run } = useConfirm(onConfirm, onClose, "Não foi possível arquivar o cartão.");
  const title = `Arquivar ${cardTitle(card)}?`;
  return (
    <ConfirmShell title={title} isMobile={isMobile} busy={busy} onClose={onClose}>
      <p style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>O cartão sai da carteira, do total “A pagar” e dos avisos.</p>
      <p data-testid="archive-counts" aria-busy={counts === null ? "true" : undefined} style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>
        {counts === null ? <>As {SKELETON} e as {SKELETON} continuam em Transações e nos relatórios. Dá para desarquivar quando quiser.</>
          : counts === false ? "As faturas e as compras continuam em Transações e nos relatórios. Dá para desarquivar quando quiser."
            : <>{counts.invoices === 1 ? "A " : "As "}{bold(counts.invoices === 1 ? "fatura" : plural(counts.invoices, "fatura", "faturas"))} e {counts.purchases === 1 ? "a " : "as "}{bold(counts.purchases === 1 ? "compra" : plural(counts.purchases, "compra", "compras"))} continuam em Transações e nos relatórios. Dá para desarquivar quando quiser.</>}
      </p>
      {pendingInvoice ? (
        <p style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>
          {`A fatura de ${monthName(pendingInvoice.month).toLowerCase()} (${fmtCents(pendingInvoice.totalCents, card.currency)}) ainda não está paga. Ela continua contando no saldo da conta que paga o cartão.`}
        </p>
      ) : null}
      {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{error}</div> : null}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: SPACE[8] }}>
        {isMobile ? null : <Btn variant="secondary" size="lg" disabled={busy} onClick={onClose}>Cancelar</Btn>}
        <Btn variant="dark" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={busy} onClick={run}>{busy ? "Arquivando…" : "Arquivar cartão"}</Btn>
      </div>
    </ConfirmShell>
  );
}
