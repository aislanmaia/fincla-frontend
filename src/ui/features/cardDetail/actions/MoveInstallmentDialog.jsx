import { useMemo, useState } from "react";

import { Btn, Select } from "../../../components/primitives.jsx";
import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { TYPE, MONEY_SIZES } from "../../../typography.js";
import { installmentOf } from "../../cardTransactions/ledgerModel.js";
import { invoiceDates } from "../../cards/model/cardLabels.js";
import { ABSENT, fmtCents, monthName, toCents } from "../../cards/model/format.js";
import { useAccountsForPayment } from "../../cards/model/hooks/useAccountsForPayment.js";
import { useFutureCommitments } from "../../cards/model/hooks/useFutureCommitments.js";
import { useInvoiceHistory } from "../../cards/model/hooks/useInvoiceHistory.js";
import { usePaidDates } from "../../cards/model/hooks/usePaidDates.js";
import { followingDescription, invoiceKey, moveDestinations, movePreview, paidInvoiceEffects } from "../../cards/model/moveInstallment.js";
import { ActionDialogShell } from "./PaidEffectDialog.jsx";

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fromKey = (key) => ({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) });

/**
 * Candidatas a destino (D-7): as faturas que existem (histórico, com a situação já derivada do ciclo) mais as previstas de
 * `by_invoice` (ainda não existem: contam como "não paga", com o vencimento pelo ciclo do cartão).
 */
export function moveCandidates({ card, history, byInvoice }) {
  const list = (history ?? []).map((i) => ({ year: i.year, month: i.month, status: i.status, paidDate: i.paidDate, dueDate: i.dueDate, isOverdue: i.isOverdue }));
  const seen = new Set(list.map(invoiceKey));
  for (const entry of byInvoice ?? []) {
    if (entry.status !== "forecast" || seen.has(invoiceKey(entry.invoice))) continue;
    list.push({ ...entry.invoice, status: "open", paidDate: null, dueDate: invoiceDates(card, entry.invoice).dueDate, isOverdue: false });
  }
  return list;
}

/** "antes" de cada fatura (N36): a que existe vale `total_amount`; a prevista vale `projected_total` (nunca `posted_amount`). */
export function moveBefore({ history, byInvoice }) {
  const before = {};
  for (const entry of byInvoice ?? []) before[invoiceKey(entry.invoice)] = { cents: toCents(entry.projected_total), status: entry.status };
  for (const i of history ?? []) before[invoiceKey(i)] = { cents: i.totalCents, status: i.status, paidDate: i.paidDate, reconciled: i.reconciled, paidAccountId: i.paidAccountId };
  return before;
}

/** A série da parcela nas faturas (do inventário de `by_invoice`), mais a própria parcela quando ela não está lá (fatura paga). */
export function moveSeries({ row, byInvoice, part = installmentOf(row) }) {
  const out = [];
  for (const entry of byInvoice ?? []) {
    for (const i of entry.installments ?? []) {
      if (row.series_id != null && String(i.series_id) === String(row.series_id)) out.push({ n: i.installment_number, cents: toCents(i.amount), invoice: entry.invoice });
    }
  }
  if (part && row.invoice && !out.some((i) => i.n === part.installment_number)) out.push({ n: part.installment_number, cents: toCents(part.amount), invoice: row.invoice });
  return out;
}

const field = (isMobile) => ({ ...TYPE.input, boxSizing: "border-box", width: "100%", height: isMobile ? CONTROL_H.xl : TOUCH_TARGET, padding: `0 ${isMobile ? SPACE[14] : SPACE[12]}px`, borderRadius: isMobile ? RADIUS.chip : RADIUS.control, border: `1px solid ${T.borderHov}`, background: T.surface, color: T.ink });

/** A compra à vista como "parcela 1/1" só para o cálculo da prévia; o valor é o da compra (nunca zero inventado). */
function asSingleInstallment(row) {
  return { ...row, installment_info: [{ installment_number: 1, total_installments: 1, amount: row.value ?? null, due_date: null, purchase_date: null }] };
}

function ScopeOption({ checked, title, support, onSelect }) {
  return (
    <label style={{ display: "flex", alignItems: "flex-start", gap: SPACE[10], padding: `${SPACE[12]}px ${SPACE[14]}px`, borderRadius: RADIUS.chip, border: `${checked ? 2 : 1}px solid ${checked ? T.ink : T.border}`, cursor: "pointer" }}>
      <input type="radio" name="move-scope" checked={checked} onChange={onSelect} style={{ marginTop: SPACE[2] }} />
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
        <span style={{ ...TYPE.support, fontWeight: 600, color: T.ink }}>{title}</span> {/* tokens-ok: título da opção 13/600 (JN.19) */}
        <span style={{ ...TYPE.note, color: T.inkLight }}>{support}</span>
      </span>
    </label>
  );
}

/**
 * Soma as linhas das prévias de cada parcela por fatura e só depois tira as de variação 0 (uma parcela que sai e outra que entra na
 * mesma fatura se anulam). `deltas` = variação somada por fatura, para os efeitos N36a do lote.
 */
export function mergePreviews(previews) {
  const merged = new Map();
  for (const p of previews) {
    for (const r of p.rows) {
      const prev = merged.get(r.key);
      if (!prev) merged.set(r.key, { ...r });
      else { prev.deltaCents += r.deltaCents; prev.afterCents = prev.beforeCents == null ? null : prev.beforeCents + prev.deltaCents; }
    }
  }
  const deltas = {};
  for (const [key, r] of merged) deltas[key] = r.deltaCents;
  const rows = [...merged.values()].filter((r) => r.deltaCents !== 0).sort((a, b) => a.key.localeCompare(b.key));
  return { rows, deltas };
}

/**
 * Janela "Mover parcela para outra fatura" (JN.19, N36, N36a; celular: folha). `rows` = parcelas escolhidas (1 = do painel;
 * várias = lote T7, à vista ignorada); escopo "Só esta parcela" (`single`) ou "Esta e as próximas" (`following`); destino em 2 grupos
 * (D-7); a prévia mostra "antes → depois" de cada fatura afetada e, com fatura paga na origem ou no destino, os efeitos da N36a.
 * `move` = `useMoveInstallment(...)` do host: o aviso com Desfazer e a recarga vêm dele. Fecha ao dar certo; no erro fica aberta.
 */
export function MoveInstallmentDialog({ card, rows = [], organizationId, isMobile = false, today, move, scope: initialScope = "single", onClose }) {
  // Uma compra à vista escolhida SOZINHA (painel da compra) também muda de fatura: a janela é a mesma, sem texto de parcela nem escopo
  // (`cash`); a API trata como uma parcela única. Em lote a à vista continua ignorada (T7).
  const cash = rows.length === 1 && !installmentOf(rows[0]) && rows[0]?.id != null && rows[0]?.value != null && rows[0]?.series_id != null; // sem série a API recusa (404): não oferece
  const movable = cash ? [asSingleInstallment(rows[0])] : rows.filter((row) => installmentOf(row));
  // A parcela da linha: a real, ou (à vista) a "1/1" montada acima.
  const partOf = (row) => (cash ? row.installment_info[0] : installmentOf(row));
  const enabled = movable.length > 0 && Boolean(card) && Boolean(organizationId);
  const history = useInvoiceHistory({ organizationId, card, months: 24, today, enabled });
  const paidDates = usePaidDates({ organizationId, card, invoices: history.invoices, enabled });
  const commitments = useFutureCommitments({ organizationId, card, enabled });
  const accounts = useAccountsForPayment({ organizationId, card, paidDate: null, enabled });
  const [target, setTarget] = useState("");
  const [pickedScope, setScope] = useState(initialScope);
  const scope = cash ? "single" : pickedScope;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  // "Esta e as próximas" com duas parcelas da mesma compra: só a menor vai, a outra já anda junto (senão andaria duas vezes).
  const sending = useMemo(() => {
    if (scope !== "following") return movable;
    const lowest = new Map();
    for (const row of movable) {
      if (row.series_id == null) continue;
      const n = partOf(row).installment_number;
      if (!lowest.has(String(row.series_id)) || n < lowest.get(String(row.series_id))) lowest.set(String(row.series_id), n);
    }
    return movable.filter((row) => row.series_id == null || partOf(row).installment_number === lowest.get(String(row.series_id)));
  }, [movable, scope]);

  const currency = card?.currency ?? null;
  const groups = useMemo(() => moveDestinations({ candidates: moveCandidates({ card, history: paidDates.invoices, byInvoice: commitments.byInvoice }) }).groups, [card, paidDates.invoices, commitments.byInvoice]);
  const before = useMemo(() => moveBefore({ history: paidDates.invoices, byInvoice: commitments.byInvoice }), [paidDates.invoices, commitments.byInvoice]);
  const accountNames = useMemo(() => Object.fromEntries((accounts.options ?? []).filter((a) => a.name).map((a) => [a.id, a.name])), [accounts.options]);
  const targetInvoice = target ? fromKey(target) : null;

  const preview = useMemo(() => {
    if (!targetInvoice || movable.length === 0) return null;
    // Quem já está no destino não anda (o `moveMany` também o ignora); só se TODOS estão no destino a prévia fica desabilitada.
    const moving = sending.filter((row) => !(row.invoice && row.invoice.year === targetInvoice.year && row.invoice.month === targetInvoice.month));
    if (moving.length === 0) return { disabled: true, rows: [], effects: [] };
    const previews = moving.map((row) => movePreview({ n: partOf(row).installment_number, scope, origin: row.invoice, target: targetInvoice, seriesInstallments: moveSeries({ row, byInvoice: commitments.byInvoice, part: partOf(row) }), before, accountNames, cardAccountId: card?.account_id ?? null, currency }));
    const { rows, deltas } = mergePreviews(previews);
    // N36a do lote: as variações de TODAS as parcelas por fatura paga, somadas, e só depois o texto.
    return { disabled: previews.some((p) => p.disabled), rows, effects: paidInvoiceEffects({ deltas, before, accountNames, cardAccountId: card?.account_id ?? null, currency }) };
  }, [targetInvoice, movable.length, sending, scope, commitments.byInvoice, before, accountNames, card?.account_id, currency]);

  const first = movable[0] ?? null;
  const part = first ? partOf(first) : null;
  const title = movable.length > 1 ? `Mover ${movable.length} parcelas para outra fatura` : `Mover ${first?.description ?? "a parcela"} para outra fatura`;
  const lastInvoice = useMemo(() => {
    const series = first ? moveSeries({ row: first, byInvoice: commitments.byInvoice, part: partOf(first) }) : [];
    return series.map((i) => i.invoice).sort((a, b) => (a.year - b.year) || (a.month - b.month)).pop() ?? null;
  }, [first, commitments.byInvoice]);
  const followingText = targetInvoice && lastInvoice && first?.invoice ? followingDescription({ lastInvoice, origin: first.invoice, target: targetInvoice }) : "Esta e as seguintes andam juntas.";

  // BE-7: com fatura paga em QUALQUER ponta (origem, uma do meio em "esta e as próximas" ou o destino) o saldo da conta que pagou muda.
  // `preview.effects` traz uma entrada por fatura paga afetada (N36a); o destino é a única que não é "origem".
  const targetKey = targetInvoice ? invoiceKey(targetInvoice) : null;
  const targetPaid = targetKey != null && before[targetKey]?.status === "paid";
  const originPaid = (preview?.effects ?? []).some((effect) => effect.key !== targetKey);

  const submit = async () => {
    setBusy(true); setProblem(null);
    const items = sending.map((row) => ({ transactionId: row.id, n: cash ? null : partOf(row).installment_number, purchase: row.description, origin: row.invoice }));
    const result = items.length === 1
      ? await move.move({ ...items[0], target: targetInvoice, scope, count: 1, originPaid, targetPaid })
      : await move.moveMany({ items, target: targetInvoice, scope, originPaid, targetPaid });
    if (!result.ok) { setBusy(false); setProblem(result.message ?? null); return; }
    setBusy(false);
    onClose();
  };
  const error = problem ?? move?.error ?? null;

  return (
    <ActionDialogShell title={title} isMobile={isMobile} wide busy={busy} onClose={onClose}>
      {movable.length === 0 ? (
        <>
          <p role="status" style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>Só parcelas de compras parceladas podem mudar de fatura. Nenhum item selecionado é parcelado.</p>
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn variant="secondary" size={isMobile ? "xl" : "lg"} onClick={onClose}>Cancelar</Btn></div>
        </>
      ) : (
        <>
          <div style={{ ...TYPE.rowText, color: T.inkMid }}>
            {movable.length > 1
              ? `${movable.length} parcelas${movable.length < rows.length ? ` (${rows.length - movable.length} à vista ignorada${rows.length - movable.length === 1 ? "" : "s"})` : ""}`
              : `${cash ? "" : `Parcela ${part.installment_number}/${part.total_installments} · `}${fmtCents(toCents(part.amount), currency)} · hoje na fatura de ${first.invoice ? monthName(first.invoice.month) : ABSENT}`}
          </div>
          {cash ? null : (
            <div role="radiogroup" aria-label="Quais parcelas" style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
              <ScopeOption checked={scope === "single"} title="Só esta parcela" support="As outras ficam onde estão." onSelect={() => setScope("single")} />
              <ScopeOption checked={scope === "following"} title="Esta e as próximas" support={followingText} onSelect={() => setScope("following")} />
            </div>
          )}
          <label style={{ display: "flex", flexDirection: "column", gap: SPACE[6], ...TYPE.chipLabel, color: T.inkMid }}>Para a fatura
            <Select aria-label="Para a fatura" value={target} style={field(isMobile)} onChange={(event) => setTarget(event.target.value)}>
              <option value="">Escolha a fatura…</option>
              {groups.map((group) => (
                <optgroup key={group.title ?? "open"} label={group.title ?? ""}>
                  {group.options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </optgroup>
              ))}
            </Select>
          </label>
          {(commitments.status === "error" || history.status === "error") ? (
            <div role="alert" style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap", ...TYPE.note, color: T.redDeep }}>
              <span>Não foi possível calcular a prévia.</span>
              <Btn variant="secondary" size="sm" onClick={() => { if (commitments.status === "error") commitments.retry(); if (history.status === "error") history.retry(); }}>Tentar de novo</Btn>
            </div>
          ) : null}
          {preview && !preview.disabled && (preview.rows.length > 0 || preview.effects.length > 0) ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
              {preview.rows.length > 0 ? <span style={{ ...TYPE.chipLabel, color: T.inkMid }}>Como ficam as faturas</span> : null}
              {preview.rows.map((r) => (
                <div key={r.key} data-testid="move-preview-row" style={{ ...TYPE.rowText, paddingBottom: SPACE[8], borderBottom: `1px solid ${T.grayLight}` }}>
                  {`${cap(monthName(r.invoice.month))} · `}<span style={{ color: T.inkLight }}>{fmtCents(r.beforeCents, currency)}</span>{" → "}<b style={{ ...MONEY_SIZES.row }}>{fmtCents(r.afterCents, currency)}</b>
                </div>
              ))}
              {preview.effects.flatMap((e) => e.lines.map((line, index) => <div key={`${e.key}-${index}`} style={{ ...TYPE.note, color: T.inkMid }}>{line}</div>))}
            </div>
          ) : null}
          {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{error}</div> : null}
          <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: SPACE[8] }}>
            {isMobile ? null : <Btn variant="secondary" size="lg" onClick={onClose} disabled={busy}>Cancelar</Btn>}
            <Btn variant="dark" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={!targetInvoice || !preview || preview.disabled || busy} onClick={submit}>{busy ? "Movendo…" : cash ? "Mover compra" : "Mover parcela"}</Btn>
          </div>
        </>
      )}
    </ActionDialogShell>
  );
}
