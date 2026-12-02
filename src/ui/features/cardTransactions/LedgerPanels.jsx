import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { Badge, Btn } from "../../components/primitives.jsx";
import { formatYmdToBrDisplay, pickCategoryTagFromApiTransaction } from "../../data/transactionsAdapter.js";
import { formatMoneyAbs } from "../../money/formatMoney.js";
import { T } from "../../tokens.js";
import { G, NUM } from "../../typography.js";
import { LedgerModal } from "./LedgerDialogs.jsx";
import { forecastEnd, installmentOf, remainingInstallments } from "./ledgerModel.js";
import { ConfirmActionInline } from "../transactions/ConfirmAction.jsx";
import { deleteConfirmTx } from "./deleteConfirmTx.js";

const statusText = (row) => row.type === "refund" ? "Estorno" : row.status === "paid" ? "Paga" : row.status === "confirmed" ? "A pagar" : "Pendente";
const line = { ...G, display: "flex", justifyContent: "space-between", gap: 10, borderBottom: `1px solid ${T.border}`, padding: "10px 0", fontSize: 12 };

function Rows({ entries }) {
  return entries.map(([label, value]) => <div key={label} style={line}><span style={{ color: T.inkMid }}>{label}</span><strong style={NUM}>{value}</strong></div>);
}

/** Detalhe do lançamento: dados, cronograma da parcela, mudança de fatura e estorno. */
/**
 * `onDelete` abre a pergunta de exclusão. No desktop a página responde com o modal de /transactions; no toque
 * ela devolve `confirmingDelete` e a pergunta ocupa o lugar do botão, como na sanfona de /transactions.
 */
export function LedgerDetail({ row, currency, closeRef, onClose, onOpen, onMove, onRefund, onOpenOriginal, onDelete = null, confirmingDelete = false, deleteBusy = false, onConfirmDelete, onCancelDelete }) {
  // Mover fatura e estornar valem para o cartão da tela: em "todos os cartões" a página não passa as ações.
  const code = row.value_currency || currency;
  const money = (value) => code ? formatMoneyAbs(value, code) : "—";
  const part = installmentOf(row);
  const rest = remainingInstallments(row);
  const hasRefund = (row.refunds_summary?.count ?? 0) > 0;
  const category = pickCategoryTagFromApiTransaction(row)?.label || row.category || "—";
  // A pergunta toma o lugar do botão focado: o foco vai para o Cancelar dela (caminho seguro), não cai no body.
  const confirmRef = useRef(null);
  // Cancelada, o foco volta ao Excluir que a abriu.
  const askedRef = useRef(false);
  useEffect(() => {
    if (confirmingDelete || askedRef.current) confirmRef.current?.querySelector("button")?.focus();
    askedRef.current = confirmingDelete;
  }, [confirmingDelete]);
  return <>
    <button ref={closeRef} type="button" aria-label="Fechar detalhes" onClick={onClose} style={{ float: "right", border: 0, background: "none", cursor: "pointer" }}><X size={18} /></button>
    <h2 style={{ ...G, margin: "0 0 6px", fontSize: 18 }}>{row.description}</h2>
    <div style={{ marginBottom: 14 }}><Badge bg={T.greenLight} color={T.green}>{category}</Badge></div>
    <Rows entries={[["Data", formatYmdToBrDisplay(String(row.date).slice(0, 10)) || row.date], ["Valor", money(row.value)], ["Situação", statusText(row)]]} />
    {part && <>
      <h3 style={{ ...G, fontSize: 14, margin: "18px 0 4px" }}>Parcela</h3>
      <Rows entries={[
        ["Parcela atual", `${part.installment_number}/${part.total_installments}`],
        ["Por parcela", money(part.amount)],
        ["Restam", rest === 0 ? "quitada" : `${rest}× · ${money(part.amount * rest)}`],
        ["Total original", money(part.amount * part.total_installments)],
        ["Última parcela (prevista)", forecastEnd(row) ?? "—"],
        ["Vencimento desta parcela", formatYmdToBrDisplay(part.due_date) || "—"],
      ]} />
      <p style={{ ...G, fontSize: 11, color: T.inkMid }}>Cronograma regular: total e última parcela somam o valor desta parcela; centavos de arredondamento podem diferir do banco.</p>
      {onMove && <Btn variant="outGray" onClick={() => onMove(row)} style={{ width: "100%" }}>↻ Mover para outra fatura</Btn>}
    </>}
    {onOpen && <Btn variant="blue" onClick={() => onOpen(row)} style={{ width: "100%", marginTop: 16 }}>↗ {row.type === "refund" ? "Abrir lançamento do estorno" : part ? "Abrir lançamento da compra" : "Abrir lançamento"}</Btn>}
    <div style={{ marginTop: 16 }}>
      {row.type === "refund"
        ? (row.refund_of_transaction_id ? <Btn variant="outGray" onClick={() => onOpenOriginal(row.refund_of_transaction_id)} style={{ width: "100%" }}>↗ Ver lançamento original</Btn> : null)
        : hasRefund
          ? <p role="status" style={{ ...G, margin: 0, fontSize: 12, color: T.green, fontWeight: 700 }}>✓ Esta compra possui estorno relacionado</p>
          : !onRefund ? null : <button type="button" onClick={() => onRefund(row)} style={{ ...G, width: "100%", minHeight: 40, border: `1.5px dashed ${T.green}`, borderRadius: 10, background: T.greenLight, color: T.green, fontWeight: 700, cursor: "pointer" }}>↺ Lançar estorno desta compra</button>}
    </div>
    {onDelete && <div ref={confirmRef} style={{ marginTop: 16 }}>
      {confirmingDelete
        ? <ConfirmActionInline kind="delete" desc={row.description} tx={deleteConfirmTx(row, currency)} busy={deleteBusy} onConfirm={() => onConfirmDelete?.(row)} onCancel={() => onCancelDelete?.()} />
        : <button type="button" onClick={() => onDelete(row)} style={{ ...G, width: "100%", minHeight: 40, borderRadius: 10, border: `1px solid ${T.red}44`, background: T.surface, color: T.red, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>🗑 Excluir</button>}
    </div>}
  </>;
}

const ICONS = { uncategorized: "🏷", duplicate: "⚠️", insight: "💡" };

/**
 * Drawer do Assistente (bottom sheet no celular): observações do servidor sobre o recorte INTEIRO, cada uma com a ação
 * possível. A sugestão de categoria só é aplicada pelo botão: `onApply` devolve o texto do erro (ou `null`).
 */
export function AssistantDrawer({ insights, loading = false, error = null, categoryLabelOf = null, onClose, onSelect, onCategorize, onApply, onRetry = null, isMobile = false }) {
  const [applying, setApplying] = useState(null);
  const [failure, setFailure] = useState(null);
  const apply = async (suggestion) => {
    setApplying(suggestion.categoryTagId); setFailure(null);
    const failed = await onApply(suggestion);
    setApplying(null);
    if (failed) setFailure(failed);
  };
  return <LedgerModal writes title="Assistente" side={!isMobile} sheet={isMobile} onClose={onClose}>
    <p style={{ ...G, margin: 0, fontSize: 11, color: T.inkMid }}>{loading || error ? "Observações sobre o recorte inteiro, não só os lançamentos carregados na tela." : `Observações sobre os ${insights.scanned.toLocaleString("pt-BR")} lançamentos do recorte, não só os carregados na tela.`}</p>
    {loading && <p role="status" style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>Analisando o recorte…</p>}
    {error && <p role="alert" style={{ ...G, margin: 0, fontSize: 12, color: T.red }}>{error}</p>}
    {error && onRetry && <Btn variant="outGray" small onClick={onRetry}>Tentar de novo</Btn>}
    {failure && <p role="alert" style={{ ...G, margin: 0, fontSize: 12, color: T.red }}>{failure}</p>}
    {!loading && !error && insights.items.length === 0 && <p role="status" style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>Nada fora do comum no recorte.</p>}
    {insights.items.map((item, index) => <section key={`${item.kind}-${index}`} aria-label={item.title} style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <strong style={{ ...G, fontSize: 12 }}><span aria-hidden="true">{ICONS[item.kind]} </span>{item.title}</strong>
      <span style={{ ...G, fontSize: 11, color: T.inkMid }}>{item.detail}</span>
      {item.kind === "uncategorized" && item.suggestions.map((suggestion) => {
        const name = categoryLabelOf?.(suggestion.categoryTagId) ?? suggestion.categoryName;
        return <div key={suggestion.categoryTagId} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ ...G, fontSize: 11, color: T.inkMid }}>Sugestão: {name} para {suggestion.rowIds.length} {suggestion.rowIds.length === 1 ? "lançamento" : "lançamentos"} — {suggestion.basis}.</span>
          <Btn variant="blue" small disabled={applying !== null} onClick={() => apply(suggestion)}>{applying === suggestion.categoryTagId ? "Aplicando…" : `Aplicar sugestão: ${name} (${suggestion.rowIds.length})`}</Btn>
        </div>;
      })}
      {item.kind === "uncategorized" && <Btn variant="outGray" small onClick={() => onCategorize(item.rowIds)}>Categorizar</Btn>}
      {item.kind === "duplicate" && <Btn variant="outGray" small onClick={() => onSelect(item.rowIds)}>Revisar</Btn>}
    </section>)}
  </LedgerModal>;
}
