import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";

import { getCategoryCatalog } from "../../../../api/tags";
import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { InstallmentTicks } from "../../../components/InstallmentTicks.jsx";
import { Btn, Select } from "../../../components/primitives.jsx";
import { SkelBlock } from "../../../components/Skeleton.jsx";
import { SideDrawer } from "../../../components/SideDrawer.jsx";
import { pickCategoryTagFromApiTransaction, pickDetailTagMetaMapFromApiTransaction } from "../../../data/transactionsAdapter.js";
import { CONTROL_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { cardShortName } from "../../cards/model/cardLabels.js";
import { ABSENT, fmtCents, monthShort, toCents } from "../../cards/model/format.js";
import { useFutureCommitments } from "../../cards/model/hooks/useFutureCommitments.js";
import { requestKey, useKeyedResource } from "../../cards/model/hooks/requestKey.js";
import { useUpdateCardTransaction } from "../../cards/model/hooks/useUpdateCardTransaction.js";
import { purchaseRemainingCents, remainingInstallments } from "../../cards/model/installments.js";

/** "2027-07-07" -> "jul/27" (JN.08 "última vence"). `null` quando a data não vem. */
const monthYear = (ymd) => {
  const match = /^(\d{4})-(\d{2})/.exec(String(ymd ?? ""));
  return match ? `${monthShort(Number(match[2]))}/${match[1].slice(2)}` : null;
};

/**
 * JN.07/JN.08 (N1–N3): o que a faixa e o resumo sabem da série desta compra, a partir de `useFutureCommitments`
 * (`by_invoice[].installments[]` + `remaining_balance`). Lista de pagas ausente = desconhecido (`paidNumbers: null`): a faixa fica
 * neutra e o resumo não afirma quantas estão pagas. Saldo restante incompleto = "—", nunca zero.
 */
/** Mesma regra do formulário de lançamento (`mergeTransactionTagIds`): categoria primeiro, depois as etiquetas de detalhe, sem repetir. */
const mergeTagIds = (categoryId, detailIds) => [...new Set([String(categoryId), ...detailIds.map(String)])];

export function purchaseSeriesView({ transaction, byInvoice, remainingBalance }) {
  const part = transaction?.installment_info?.[0] ?? null;
  const seriesId = transaction?.series_id ?? null;
  const n = part?.installment_number ?? null;
  const total = part?.total_installments ?? null;
  let paidNumbers = null;
  for (const entry of byInvoice ?? []) {
    const hit = (entry.installments ?? []).find((i) => seriesId != null && String(i.series_id) === String(seriesId));
    if (hit && Array.isArray(hit.paid_installment_numbers)) { paidNumbers = hit.paid_installment_numbers; break; }
  }
  const series = (remainingBalance?.series ?? []).find((s) => seriesId != null && String(s.series_id) === String(seriesId));
  const left = n != null && total != null ? remainingInstallments(n, total) : null;
  const remainingCents = purchaseRemainingCents({ remainingBalance, byInvoice, seriesId });
  return { n, total, paidNumbers, left, remainingCents, lastDue: monthYear(series?.last_due_date) };
}

const fieldStyle = (isMobile) => ({ ...TYPE.input, boxSizing: "border-box", width: "100%", height: isMobile ? CONTROL_H.xl : TOUCH_TARGET, padding: `0 ${isMobile ? SPACE[14] : SPACE[12]}px`, borderRadius: isMobile ? RADIUS.chip : RADIUS.control, border: `1px solid ${T.borderHov}`, background: T.surface, color: T.ink });
const Label = ({ text, children }) => (
  <label style={{ display: "flex", flexDirection: "column", gap: SPACE[6], ...TYPE.chipLabel, color: T.inkMid }}>{text}{children}</label>
);

function Option({ title, support, tone = "default", isMobile, onClick }) {
  const danger = tone === "danger";
  return (
    <button type="button" data-testid="purchase-option" onClick={onClick}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[4], textAlign: "left", cursor: "pointer", background: T.surface, border: `1px solid ${danger ? T.redBorder : T.border}`, borderRadius: RADIUS.chip, padding: isMobile ? `0 ${SPACE[16]}px` : `${SPACE[12]}px ${SPACE[14]}px`, minHeight: isMobile ? CONTROL_H.xl : 0, justifyContent: "center" }}>
      <span style={{ ...TYPE.rowName, color: danger ? T.redDeep : T.ink }}>{title}</span>
      <span style={{ ...TYPE.note, color: T.inkLight }}>{support}</span>
    </button>
  );
}

/**
 * Gaveta (computador, JN.01–JN.16) e folha (celular, JN.22) "corrigir uma compra". Mostra a série (faixa de parcelas e resumo),
 * deixa trocar categoria e descrição de TODAS as parcelas (`PUT /transactions/{id}`, sem Desfazer) e oferece Ver as N parcelas,
 * Mover, Lançar estorno e Excluir a compra, que o host abre. Salvar fecha ao dar certo; no erro a gaveta fica com a mensagem.
 */
export function PurchasePanel({ card, transaction, organizationId, isMobile = false, notices, reload = [], onMove, onRefund, onDelete, onSeeInstallments, onClose }) {
  const commitments = useFutureCommitments({ organizationId, card });
  const catalog = useKeyedResource({ key: organizationId ? requestKey("catalog", organizationId, "expense") : null, load: () => getCategoryCatalog(organizationId, "expense") });
  const update = useUpdateCardTransaction({ organizationId, notices, reload });
  const current = pickCategoryTagFromApiTransaction(transaction)?.id ?? "";
  const [categoryId, setCategoryId] = useState(current);
  const [description, setDescription] = useState(transaction.description ?? "");
  const [problem, setProblem] = useState(null);
  useEffect(() => { setCategoryId(current); setDescription(transaction.description ?? ""); setProblem(null); }, [transaction.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const view = useMemo(() => purchaseSeriesView({ transaction, byInvoice: commitments.byInvoice, remainingBalance: commitments.remainingBalance }), [transaction, commitments.byInvoice, commitments.remainingBalance]);
  const part = transaction.installment_info?.[0] ?? null;
  // À vista = 1 parcela só (ou nenhuma `installment_info`): sem faixa de parcelas, sem "Ver as N parcelas", sem texto de parcela.
  const cash = !(Number(part?.total_installments) > 1);
  const currency = card.currency ?? transaction.value?.currency ?? null;
  const totalCents = toCents(transaction.value);
  const eachCents = toCents(part?.amount);
  const count = view.total ?? 0;
  const subtitle = cash
    ? (totalCents ?? eachCents) == null ? "" : fmtCents(totalCents ?? eachCents, currency)
    : `${totalCents == null ? "" : `${fmtCents(totalCents, currency)} em `}${count}× de ${fmtCents(eachCents, currency)}`;
  const paidCount = view.paidNumbers ? view.paidNumbers.length : null;
  const loadingSeries = commitments.status === "loading" || commitments.status === "idle";
  const failedSeries = commitments.status === "error";
  const skeleton = <span data-testid="purchase-skeleton" style={{ display: "inline-block", verticalAlign: "middle" }}><SkelBlock width={SPACE[28]} height={SPACE[10]} radius={RADIUS.swatch} /></span>;
  // JN.08: "{n}/{N}" em negrito; o total e as pagas vêm à parte (esqueleto enquanto chegam; erro não inventa número).
  const summaryParts = [
    <b key="n" style={{ ...TYPE.rowName, color: T.ink }}>{`${view.n}/${view.total}`}</b>,
    loadingSeries ? <span key="p">{skeleton} pagas</span> : paidCount == null ? null : `${paidCount} ${paidCount === 1 ? "paga" : "pagas"}`,
    view.left == null ? null : <span key="f">{view.left === 1 ? "falta" : "faltam"} {view.left}{failedSeries ? "" : <> ({loadingSeries ? skeleton : view.remainingCents == null ? ABSENT : fmtCents(view.remainingCents, currency)})</>}</span>,
    !loadingSeries && view.lastDue ? `última vence ${view.lastDue}` : null,
  ].filter(Boolean);
  const summary = summaryParts.flatMap((part, index) => (index === 0 ? [part] : [" · ", part]));
  const overline = `${cash ? "Compra à vista" : "Compra parcelada"} · ${cardShortName(card)}`;

  const save = async () => {
    setProblem(null);
    const result = await update.save({ transaction, description, tagIds: categoryId && categoryId !== current ? mergeTagIds(categoryId, Object.keys(pickDetailTagMetaMapFromApiTransaction(transaction))) : undefined });
    if (result.ok) onClose();
    else setProblem(result.message ?? null);
  };

  const body = (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[12] : SPACE[20] }}>
      {cash ? null : (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          <span style={{ ...TYPE.chipLabel, color: T.inkMid }}>Parcelas</span>
          <InstallmentTicks total={view.total} paidNumbers={view.paidNumbers} current={view.n} />
          <div data-testid="purchase-summary" style={{ ...TYPE.support, color: T.inkMid }}>{summary}</div>
          {failedSeries ? (
            <div role="alert" style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap", ...TYPE.note, color: T.redDeep }}>
              <span>Não foi possível abrir o lançamento original.</span>
              <Btn variant="secondary" size="sm" onClick={commitments.retry}>Tentar de novo</Btn>
            </div>
          ) : null}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
        <Label text="Categoria">
          <Select aria-label="Categoria" value={categoryId} style={fieldStyle(isMobile)} onChange={(event) => setCategoryId(event.target.value)}>
            {(catalog.data?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Label>
        {cash ? null : <span style={{ ...TYPE.note, color: T.inkLight }}>{`Muda as ${count} parcelas de uma vez.`}</span>}
      </div>
      <Label text="Descrição">
        <input aria-label="Descrição" value={description} onChange={(event) => setDescription(event.target.value)} style={fieldStyle(isMobile)} />
      </Label>
      {problem || update.error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{problem ?? update.error}</div> : null}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: SPACE[8] }}>
        <Btn variant="dark" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={update.pending} style={isMobile ? undefined : { flex: 1 }} onClick={save}>{update.pending ? "Salvando…" : "Salvar"}</Btn>
        {cash ? null : <Btn variant="secondary" size={isMobile ? "xl" : "lg"} full={isMobile} onClick={() => onSeeInstallments(transaction)}>{`Ver as ${count} parcelas`}</Btn>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10], paddingTop: SPACE[16], borderTop: `1px solid ${T.border}` }}>
        <span style={{ ...TYPE.chipLabel, color: T.inkMid }}>A compra está na fatura errada ou foi devolvida?</span>
        {cash && transaction.series_id == null ? null : <Option isMobile={isMobile} title="Mover para outra fatura" support="Mostra antes como ficam as duas faturas" onClick={() => onMove(transaction)} />}
        <Option isMobile={isMobile} title="Lançar estorno" support="Devolução total ou de parte; a fatura mostra o crédito" onClick={() => onRefund(transaction)} />
        <Option isMobile={isMobile} tone="danger" title="Excluir a compra" support={cash ? "Apaga a compra; dá para desfazer logo depois" : `Apaga as ${count} parcelas; dá para desfazer logo depois`} onClick={() => onDelete(transaction)} />
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet native trapFocus writes="change" title={transaction.description} ariaLabel={transaction.description} subtitle={subtitle} sheetHeight="700px" onClose={onClose}>
        <div style={{ padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` }}>{body}</div>
      </BottomSheet>
    );
  }
  return (
    <SideDrawer title={transaction.description} ariaLabel={transaction.description} hideHeader appearance="card" width={SIZE.purchaseDrawer} writes="change" onClose={onClose}>
      <div style={{ padding: `${SPACE[24]}px ${SPACE[28]}px`, display: "flex", flexDirection: "column", gap: SPACE[20] }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: SPACE[12] }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
            <span style={{ ...TYPE.note, color: T.inkLight }}>{overline}</span>
            <h2 style={{ ...TYPE.drawerTitle, margin: 0, color: T.ink }}>{transaction.description}</h2>
            <span style={{ ...TYPE.rowText, color: T.inkMid }}>{subtitle}</span>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, color: T.ink, cursor: "pointer" }}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {body}
      </div>
    </SideDrawer>
  );
}
