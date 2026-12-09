import React from "react";

import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T } from "../../../tokens";
import { TYPE } from "../../../typography";
import { fmtDate, fmtDayMonth, fmtMoney, fmtMonthName } from "../model/debtFormat.js";

const box = { display: "flex", flexDirection: "column", gap: SPACE[10], padding: `${SPACE[12]}px ${SPACE[16]}px`, borderRadius: RADIUS.panel, background: T.amberLight, color: T.amberInk };

function ChoiceButton({ amount, caption, onClick, disabled }) {
  return (
    <Btn variant="outGray" onClick={onClick} disabled={disabled} style={{ flex: 1, flexDirection: "column", alignItems: "flex-start", gap: SPACE[2], background: T.surface }}>
      <span style={{ ...TYPE.rowName, color: T.ink }}>{amount}</span>
      <span style={{ ...TYPE.rowMeta, color: T.inkMid }}>{caption}</span>
    </Btn>
  );
}

/**
 * Faixa “a confirmar” (âmbar, não some com período, R-G14).
 *
 * - `kind="prepayment"` (A14): extra registrado com “Não sei”. `application` = item de
 *   `pending_confirmations.prepayment_applications[]`; `currentInstallment` = a parcela de hoje (fica igual em “termina
 *   antes”); `nextDueDate` = vencimento seguinte. Os botões chamam `onResolve("reduce_term" | "reduce_payment", application)`.
 * - `kind="reopened"` (D16): parcelas que voltaram de uma quitação desfeita. `count` + `total`; “Conferir ›” chama `onResolve()`.
 * `pending` desabilita os botões enquanto a escrita voa.
 */
export function ConfirmPendingBanner({ kind, application = null, currentInstallment = null, nextDueDate = null, count = 0, total = null, currency = null, pending = false, onResolve }) {
  if (kind === "reopened") {
    const n = Number(count);
    if (!Number.isInteger(n) || n <= 0) return null;
    const text = `${n} ${n === 1 ? "parcela" : "parcelas"} a confirmar · ${fmtMoney(total, currency)}`;
    return (
      <section aria-label="Parcelas a confirmar" style={{ ...box, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <span style={{ ...TYPE.rowName, color: T.amberInk }}>{text}</span>
        <Btn variant="ghost" small disabled={pending} onClick={() => onResolve?.()} style={{ ...TYPE.link, color: T.amberInk }}>Conferir ›</Btn>
      </section>
    );
  }
  if (kind !== "prepayment" || !application) return null;
  const cur = currency ?? application.amount?.currency ?? null;
  const resolve = (choice) => () => { if (!pending) onResolve?.(choice, application); };
  return (
    <section aria-label="Pagamento extra a confirmar" style={box}>
      <span style={{ ...TYPE.rowName, color: T.amberInk }}>{`Pagamento extra de ${fmtDayMonth(application.occurred_on)} · a confirmar`}</span>
      <span style={{ ...TYPE.support, color: T.amberInk }}>
        {`Sem saber a escolha do banco, o Fincla considerou “termina antes”. A parcela de ${fmtMonthName(nextDueDate)} (${fmtDate(nextDueDate)}) veio de quanto?`}
      </span>
      <div style={{ display: "flex", gap: SPACE[8] }}>
        <ChoiceButton amount={fmtMoney(currentInstallment, cur)} caption="termina antes" onClick={resolve("reduce_term")} disabled={pending} />
        <ChoiceButton amount={fmtMoney(application.if_reduce_payment?.installment, cur)} caption="parcela menor" onClick={resolve("reduce_payment")} disabled={pending} />
      </div>
    </section>
  );
}
