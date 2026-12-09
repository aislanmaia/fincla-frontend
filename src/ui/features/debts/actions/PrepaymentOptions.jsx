import React from "react";

import { Btn } from "../../../components/primitives.jsx";
import { SkelText } from "../../../components/Skeleton.jsx";
import { RADIUS, SPACE, T } from "../../../tokens";
import { MONEY_SIZES, TYPE } from "../../../typography";
import { fmtMoney, fmtMonthYear } from "../model/debtFormat.js";
import { warningLines } from "../model/debtMessages.js";
import { Note } from "./actionsCommon.jsx";

const monthsText = (n) => `${n} ${n === 1 ? "mês" : "meses"} antes`;

function OptionCard({ id, spec, title, option, detail, selected, onSelect, disabled, loading, cur }) {
  return (
    <button type="button" role="radio" aria-checked={selected} data-option={id} data-spec={spec} disabled={disabled || loading} onClick={onSelect}
      style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[4], textAlign: "left", padding: SPACE[12], background: T.surface, border: `${selected ? 2 : 1}px solid ${selected ? T.ink : T.border}`, borderRadius: RADIUS.panel, cursor: disabled ? "default" : "pointer" }}>
      <span style={{ ...TYPE.rowName, color: T.ink }}>{title}</span>
      {loading ? <SkelText sample="R$ 7.276,18 de juros a menos" /> : !option ? null : (
        <>
          <span style={{ ...MONEY_SIZES.figure, color: T.greenDeep }}>{fmtMoney(option?.interest_saved, cur)}</span>
          <span style={{ ...TYPE.support, color: T.inkMid }}>de juros a menos</span>
          <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{detail(option)}</span>
        </>
      )}
    </button>
  );
}

/** A5–A9 (Pagamento extra); em Marcar paga o mesmo bloco é A64/A65/A66/A70 (`specs` do chamador). */
const DEFAULT_SPECS = Object.freeze({ root: "A5", term: "A6", pay: "A7", unknown: "A8", unknownNote: "A9", warnings: undefined, error: undefined });

/**
 * Bloco de opções do banco (A5–A9; reaproveitado por Marcar paga, A64). Números só de E29 (`preview`); nada é recalculado aqui.
 * `choice`: `reduce_term` | `reduce_payment` | `unknown` (“Não sei”) | `null`. `baseline` = a frase “Sem o extra: …” (A5).
 * `unknownNote` = A9 (com a data/parcelas do vencimento seguinte).
 */
export function PrepaymentOptions({ preview, status, choice, onChoice, currency, baseline = null, nextDueDate = null, disabled = false, error = null, onRetry = null, locked = false, specs = DEFAULT_SPECS, errorInline = true }) {
  const loading = status === "loading" && !preview;
  const term = preview?.options?.reduce_term;
  const pay = preview?.options?.reduce_payment;
  const unknownLines = warningLines({ code: "PREPAYMENT_APPLICATION_UNKNOWN" }, { currency, nextDueDate, installmentIfReduceTerm: term?.installment_after, installmentIfReducePayment: pay?.installment_after });
  const warnings = (preview?.warnings ?? []).map((w) => warningLines(w, { currency })).filter(Boolean).flat();
  return (
    <div data-spec={specs.root} style={{ display: "flex", flexDirection: "column", gap: SPACE[10] }}>
      <span style={{ ...TYPE.link, color: T.ink }}>O que você escolheu no banco?</span>
      {baseline ? <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{baseline}</span> : null}
      {locked ? null : error && !errorInline ? null : error ? (
        <div role="alert" data-spec={specs.error} style={{ display: "flex", flexDirection: "column", gap: SPACE[6], alignItems: "flex-start", ...TYPE.note, color: T.redDeep }}>
          <span>{error.text}</span>
          {onRetry && error.retry ? <Btn variant="outGray" small onClick={onRetry}>Tentar de novo</Btn> : null}
        </div>
      ) : (
        <div role="radiogroup" aria-label="O que você escolheu no banco?" style={{ display: "flex", gap: SPACE[8] }}>
          <OptionCard id="A6" spec={specs.term} title="Termina antes, mesma parcela" option={term} cur={currency} selected={choice === "reduce_term"} loading={loading} disabled={disabled || choice === "unknown"} onSelect={() => onChoice("reduce_term")}
            detail={(o) => `${o.remaining_after} parcelas de ${fmtMoney(o.installment_after, currency)} (a última de ${fmtMoney(o.last_installment, currency)}) · termina em ${fmtMonthYear(o.payoff_date)}, ${monthsText(o.months_saved)}`} />
          <OptionCard id="A7" spec={specs.pay} title="Parcela menor, mesmo fim" option={pay} cur={currency} selected={choice === "reduce_payment"} loading={loading} disabled={disabled || choice === "unknown"} onSelect={() => onChoice("reduce_payment")}
            detail={(o) => `${o.remaining_after} parcelas de ${fmtMoney(o.installment_after, currency)} · termina em ${fmtMonthYear(o.payoff_date)}, como hoje`} />
        </div>
      )}
      <button type="button" data-spec={specs.unknown} role="checkbox" aria-checked={choice === "unknown"} disabled={disabled || locked} onClick={() => onChoice(choice === "unknown" ? null : "unknown")}
        style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[2], textAlign: "left", padding: SPACE[12], background: T.surface, border: `${choice === "unknown" ? 2 : 1}px solid ${choice === "unknown" ? T.ink : T.border}`, borderRadius: RADIUS.panel, cursor: locked ? "default" : "pointer" }}>
        <span style={{ ...TYPE.rowName, color: T.ink }}>Não sei o que escolhi</span>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>o Fincla guarda como “termina antes”, marcado “a confirmar”</span>
      </button>
      {choice === "unknown" && unknownLines ? <Note tone="amber" data-spec={specs.unknownNote}><strong style={TYPE.rowName}>{unknownLines[0]}</strong>{unknownLines[1] ? <span>{unknownLines[1]}</span> : null}</Note> : null}
      {warnings.length ? <span data-spec={specs.warnings} style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{warnings.join(" ")}</span> : null}
    </div>
  );
}
