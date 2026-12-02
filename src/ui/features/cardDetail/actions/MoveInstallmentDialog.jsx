import { useState } from "react";

import { Btn, Select } from "../../../components/primitives.jsx";
import { T } from "../../../tokens.js";
import { G } from "../../../typography.js";
import { fmtCount } from "../../../formatters.js";
import { LedgerModal, Outcome } from "../../cardTransactions/LedgerDialogs.jsx";
import { installmentOf } from "../../cardTransactions/ledgerModel.js";

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/**
 * Destinos: faturas ainda editáveis. Parte da fatura ATUAL do backend (ou do mês do relógio, sem ela)
 * e vai 12 meses à frente; do histórico entram só as que não estão paga/fechada.
 */
function targetMonths(options, currentKey, now) {
  const match = /^(\d{4})-(\d{2})$/.exec(currentKey ?? "");
  const base = match ? { year: Number(match[1]), month: Number(match[2]) } : { year: now.getFullYear(), month: now.getMonth() + 1 };
  const known = options.filter((option) => option.status !== "paid" && option.status !== "closed" && (option.year * 12 + option.month) >= (base.year * 12 + base.month)).map((option) => ({ year: option.year, month: option.month }));
  const ahead = Array.from({ length: 12 }, (_, index) => { const date = new Date(base.year, base.month - 1 + index, 1); return { year: date.getFullYear(), month: date.getMonth() + 1 }; });
  const seen = new Set();
  return [...known, ...ahead].filter((entry) => { const key = `${entry.year}-${entry.month}`; if (seen.has(key)) return false; seen.add(key); return true; }).sort((a, b) => (a.year - b.year) || (a.month - b.month));
}

export function MoveInstallmentDialog({ rows, invoiceOptions, currentKey = null, onSubmit, onClose, now = new Date() }) {
  const movable = rows.filter((row) => installmentOf(row));
  const months = targetMonths(invoiceOptions, currentKey, now);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    const [year, month] = target.split("-").map(Number);
    setBusy(true); setError(null);
    const failed = await onSubmit({ rows: movable, year, month });
    setBusy(false);
    if (failed) setError(failed);
  };
  return <LedgerModal writes title="Mover parcela de fatura" onClose={onClose}>
    {movable.length === 0
      ? <p role="status" style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>Só parcelas de compras parceladas podem mudar de fatura. Nenhum item selecionado é parcelado.</p>
      : <>
        <p style={{ ...G, margin: 0, fontSize: 12, color: T.inkMid }}>{fmtCount(movable.length)} parcela{movable.length === 1 ? "" : "s"}{movable.length < rows.length ? ` (${fmtCount(rows.length - movable.length)} item(ns) à vista foram ignorados)` : ""}. As demais parcelas da mesma compra são reposicionadas, um mês de intervalo entre elas.</p>
        <label style={{ ...G, display: "flex", flexDirection: "column", gap: 6, fontSize: 11, fontWeight: 700, color: T.inkMid }}>Fatura de destino
          <Select aria-label="Fatura de destino" value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Escolha…</option>
            {months.map((entry) => <option key={`${entry.year}-${entry.month}`} value={`${entry.year}-${entry.month}`}>{`${MONTH_NAMES[entry.month - 1]} ${entry.year}`}</option>)}
          </Select>
        </label>
      </>}
    <Outcome error={error} />
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><Btn variant="outGray" onClick={onClose}>Cancelar</Btn>{movable.length > 0 && <Btn variant="blue" disabled={!target || busy} onClick={submit}>{busy ? "Movendo…" : "Mover parcela"}</Btn>}</div>
  </LedgerModal>;
}
