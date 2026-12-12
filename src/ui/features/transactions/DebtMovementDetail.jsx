import React from "react";
import { X } from "lucide-react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { MovementTag } from "../../components/MovementTag.jsx";
import { SkelText } from "../../components/Skeleton.jsx";
import { RADIUS, SPACE, T } from "../../tokens";
import { G, MONEY_SIZES, TYPE } from "../../typography";
import { fmtValorDaLinha } from "./shared/transactionFormat.js";
import { toFiniteNumber } from "../../../api/money";
import { overdraftSettlement } from "./debtMovementRows.js";

/**
 * Linha aberta de uma movimentação de dívida (SPEC-telas B7, TX19–TX21): só leitura. “Editar ou desfazer é na dívida.”
 * Os dados já vêm na linha (E24), então os estados de carregando e de erro (B7 §5) existem para quem abre de um lugar
 * que ainda não os tem; a página de Transações passa a movimentação pronta.
 *
 * @param {{ movement: import("../../../api/debtsTypes").DebtMovement | null,
 *           isMobile?: boolean, loading?: boolean, error?: boolean,
 *           onRetry?: () => void, onClose?: () => void, onOpenDebt?: (debtId: string) => void }} props
 */

/* Ausência nunca vira zero (R-G1): valor nulo ou ilegível é “—”. */
const money = (value) => {
  const n = toFiniteNumber(value);
  return n == null ? "—" : fmtValorDaLinha(n, value?.currency);
};

/** Título: a quitação e o empréstimo trazem o `description` do BE; o pagamento extra é “Pagamento extra do {nome}” (TX20). */
export const movementTitle = (movement) =>
  movement.kind === "prepayment" ? `${movement.debt?.product_type === "overdraft" ? "Pagamento" : "Pagamento extra"} do ${movement.debt?.name ?? ""}` : movement.description;

export function DebtMovementDetail({ movement, isMobile = false, loading = false, error = false, onRetry, onClose, onOpenDebt, hideTitle = false }) {
  const frame = { ...G, display: "flex", flexDirection: "column", gap: SPACE[10], padding: isMobile ? SPACE[12] : SPACE[16] };

  if (error) {
    return (
      <div data-spec="TX19" role="alert" style={frame}>
        <div style={{ ...TYPE.rowText, color: T.ink }}>Não foi possível abrir esta movimentação.</div>
        {onRetry ? (
          <button type="button" onClick={onRetry}
            style={{ ...G, ...TYPE.link, alignSelf: "flex-start", background: "none", border: "none", padding: 0, cursor: "pointer", color: T.blue }}>
            Tentar de novo
          </button>
        ) : null}
      </div>
    );
  }
  if (loading || !movement) {
    return (
      <div data-spec="TX19" aria-busy="true" style={frame}>
        <SkelText as="div" sample="Quitação do Financiamento do carro" style={{ ...TYPE.drawerTitle }} />
        <SkelText as="div" sample="05/12/2026 · Conta principal" style={{ ...TYPE.rowMeta }} />
        <SkelText as="div" sample="−R$ 50.010,00" style={{ ...MONEY_SIZES.metric }} />
      </div>
    );
  }

  const spec = movement.kind === "settlement" ? "TX19" : movement.kind === "prepayment" ? "TX20" : "TX21";
  const signed = toFiniteNumber(movement.signed_amount);
  const accountName = movement.account?.name ?? null;
  const [y, m, d] = String(movement.occurred_on ?? "").slice(0, 10).split("-");
  const dateLabel = y && m && d ? `${d}/${m}/${y}` : "—";
  const debtName = movement.debt?.name ?? "";

  /* Linhas “rótulo … valor em negrito”: TYPE.rowText + MONEY_SIZES.row. Valor ausente nunca vira R$ 0,00 (R-G1). */
  const lines = [];
  if (movement.kind === "disbursement") {
    lines.push({ key: "in", text: `Entra no saldo da ${accountName ?? "conta"}. Fica fora de Receitas e do Resultado do mês.` });
  } else if (movement.kind === "prepayment" && movement.debt?.product_type === "overdraft") {
    // Cheque especial: `principal_amount` é o valor aplicado e `cost_amount` é null; a divisão é `revolving_split` (juros primeiro).
    const split = movement.revolving_split;
    if (!split) {
      lines.push({ key: "paid", label: "Valor pago", value: money(movement.amount) });
    } else {
      const pos = (v) => toFiniteNumber(v) > 0;
      if (pos(split.interest)) lines.push({ key: "interest", label: "Juros", value: money(split.interest) });
      if (pos(split.principal)) lines.push({ key: "principal", label: "Abateu o saldo", value: money(split.principal) });
      else if (pos(split.interest)) lines.push({ key: "kept", text: "O saldo não diminuiu." });
      if (pos(split.pending)) lines.push({ key: "pending", label: "Guardado para a próxima cobrança", value: money(split.pending) });
    }
  } else if (overdraftSettlement(movement)) {
    // Quitação do cheque especial: o que passou do saldo calculado não é juro nem gasto.
    const od = overdraftSettlement(movement);
    const cur = movement.amount.currency;
    lines.push({ key: "settled", label: "Quitou o saldo", value: money({ amount: String(od.settled.toFixed(2)), currency: cur }) });
    if (od.excess > 0) lines.push({ key: "excess", text: `${money(movement.cost_amount)} além do saldo calculado` });
  } else {
    lines.push({ key: "principal", label: "Abateu a dívida", value: money(movement.principal_amount) });
    if (movement.kind === "settlement") {
      if (movement.cost_amount && toFiniteNumber(movement.cost_amount) > 0) {
        lines.push({
          key: "cost",
          label: isMobile ? "Juros do período" : "Juros do período (gasto, em Financiamentos e dívidas)",
          note: isMobile ? "gasto, em Financiamentos e dívidas" : null,
          value: money(movement.cost_amount),
        });
      }
      if (movement.interest_forgone) {
        lines.push({ key: "forgone", label: "Juros que deixou de pagar", value: money(movement.interest_forgone) });
      }
    } else if (movement.cost_amount) {
      lines.push({ key: "cost", label: "Multa ou tarifa (gasto)", value: money(movement.cost_amount) });
    } else {
      lines.push({ key: "cost", label: "Multa ou tarifa", value: "não informada", plain: true });
    }
  }

  return (
    <div data-spec={spec} data-testid="debt-movement-detail" style={frame}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: SPACE[10] }}>
        <div style={{ minWidth: 0 }}>
          {hideTitle ? null : <div style={{ ...(isMobile ? TYPE.sheetTitle : TYPE.drawerTitle), color: T.ink }}>{movementTitle(movement)}</div>}
          <div style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{[dateLabel, accountName].filter(Boolean).join(" · ")}</div>
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Fechar"
            style={{ background: "none", border: "none", cursor: "pointer", display: "flex", padding: SPACE[6], color: T.inkMid }}>
            <X size={15} />
          </button>
        ) : null}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: SPACE[10], flexWrap: "wrap" }}>
        <span style={{ ...MONEY_SIZES.metric, color: signed != null && signed >= 0 ? T.green : T.red }}>
          {signed == null ? "—" : `${signed >= 0 ? "+" : "−"}${fmtValorDaLinha(Math.abs(signed), movement.signed_amount.currency)}`}
        </span>
        <MovementTag label={movement.label} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
        {lines.map((line) =>
          line.text ? (
            <div key={line.key} style={{ ...TYPE.rowText, color: T.ink }}>{line.text}</div>
          ) : (
            <div key={line.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[12] }}>
              <span style={{ ...TYPE.rowText, color: T.inkMid, minWidth: 0 }}>
                {line.label}
                {line.note ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost, display: "block" }}>{line.note}</span> : null}
              </span>
              <b style={{ ...(line.plain ? TYPE.rowText : MONEY_SIZES.row), color: T.ink, whiteSpace: "nowrap" }}>{line.value}</b>
            </div>
          ),
        )}
      </div>
      {onOpenDebt && movement.debt?.id ? (
        <button type="button" onClick={() => onOpenDebt(movement.debt.id)}
          style={{ ...G, ...TYPE.link, alignSelf: "flex-start", background: "none", border: "none", padding: 0, cursor: "pointer", color: T.blue }}>
          {`Ver ${debtName} ›`}
        </button>
      ) : null}
      <div style={{ ...TYPE.rowMeta, color: T.inkGhost }}>Só leitura aqui; editar ou desfazer é na dívida.</div>
    </div>
  );
}

/** R-TX11: o texto da confirmação de excluir uma parcela de dívida (derivado, Q8). */
export function installmentDeleteNotice(link) {
  const total = link?.installments_total;
  const of = total != null ? `${link.installment_number}/${total}` : `${link?.installment_number}ª`;
  return `Esta é a parcela ${of} de ${link?.debt_name}. Excluir tira o pagamento da dívida: ela volta a ficar a pagar. Dá para desfazer.`;
}

/**
 * Confirmação de excluir a transação de uma parcela (R-TX11). Mesmas props de `ConfirmActionModal`/`ConfirmActionInline`
 * (`tx` traz `debtLink`), para a página trocar uma pela outra. `inline` = no lugar dos botões da linha aberta (celular);
 * sem `inline`, numa folha. Diferente da confirmação comum, aqui dá para desfazer (a parcela fica “a confirmar” na dívida).
 */
export function DebtInstallmentDeleteConfirm({ tx, busy = false, onConfirm, onCancel, inline = false }) {
  const body = (
    <div role="alertdialog" aria-label="Excluir esta transação?" data-testid="debt-installment-delete-confirm"
      style={{ ...G, display: "flex", flexDirection: "column", gap: SPACE[10], padding: inline ? SPACE[12] : SPACE[16],
        borderRadius: RADIUS.panel, background: inline ? T.redLight : "transparent" }}>
      <div style={{ ...TYPE.rowText, color: T.ink }}>{installmentDeleteNotice(tx?.debtLink)}</div>
      <div style={{ display: "flex", gap: SPACE[8] }}>
        <button type="button" onClick={onConfirm} disabled={busy}
          style={{ ...G, ...TYPE.link, flex: 1, padding: SPACE[10], borderRadius: RADIUS.control, border: `1px solid ${T.red}`,
            background: T.surface, color: T.red, cursor: busy ? "default" : "pointer" }}>
          🗑 Excluir
        </button>
        <button type="button" onClick={onCancel} disabled={busy}
          style={{ ...G, ...TYPE.link, flex: 1, padding: SPACE[10], borderRadius: RADIUS.control, border: `1px solid ${T.border}`,
            background: T.surface, color: T.ink, cursor: busy ? "default" : "pointer" }}>
          Cancelar
        </button>
      </div>
    </div>
  );
  if (inline) return body;
  return (
    <BottomSheet title="Excluir esta transação?" trapFocus onClose={onCancel} dismissible={!busy}>
      {body}
    </BottomSheet>
  );
}
