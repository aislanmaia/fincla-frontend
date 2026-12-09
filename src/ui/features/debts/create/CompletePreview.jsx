import React from "react";

import { Btn } from "../../../components/primitives.jsx";
import { SkelBlock } from "../../../components/Skeleton.jsx";
import { RADIUS, SPACE, T } from "../../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../../typography.js";
import { SectionError } from "../../cardHome/HubTile.jsx";
import { ABSENT, amortizationLabel, fmtDate, fmtMoney, fmtRate, ordinal, ordinalRange } from "../model/debtFormat.js";
import { warningLines } from "../model/debtMessages.js";
import { INSUFFICIENT_DATA_TEXT, hasWarning, lastInstallmentDelta, previewRows, rateWire } from "./createModel.js";
import { InfoBox } from "./fields.jsx";

const CALCULATING = "Calculando…";
const COLS = "minmax(0, 0.7fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)";
const cell = { ...TYPE.rowText, color: T.ink };
const head = { ...TYPE.tableHead, color: T.inkLight };

function Dash() { return <span style={{ ...cell, color: T.inkGhost }}>{ABSENT}</span>; }

/** Tabela “Nº, Vencimento, Juros, Abate, Parcela” (CC8, CC10): as pagas antes numa linha só, 3 seguintes, “…” e a última. */
function ScheduleTable({ rows, currency, diverges }) {
  const lines = previewRows(rows, { diverges });
  return (
    <div role="table" aria-label="Parcelas" data-spec="CC8-table" style={{ display: "flex", flexDirection: "column" }}>
      <div role="row" style={{ display: "grid", gridTemplateColumns: COLS, gap: SPACE[8], padding: `${SPACE[6]}px 0` }}>
        {["Nº", "Vencimento", "Juros", "Abate", "Parcela"].map((l) => <div key={l} role="columnheader" style={head}>{l}</div>)}
      </div>
      {lines.map((line, i) => {
        if (line.type === "paid") {
          return (
            <div key={`p${i}`} role="row" style={{ display: "grid", gridTemplateColumns: "minmax(0, 2.5fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)", gap: SPACE[8], padding: `${SPACE[6]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
              <div role="cell" style={cell}>{`${ordinalRange(line.from, line.to)} pagas antes do Fincla`}</div><Dash /><Dash /><Dash />
            </div>
          );
        }
        if (line.type === "gap") {
          return (
            <div key={`g${i}`} role="row" style={{ ...TYPE.rowMeta, color: T.inkGhost, padding: `${SPACE[6]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
              {`… ${ordinalRange(line.from, line.to)}${line.each ? ` · ${fmtMoney(line.each, currency)} cada` : ""}`}
            </div>
          );
        }
        const r = line.row;
        return (
          <div key={r.seq} role="row" style={{ display: "grid", gridTemplateColumns: COLS, gap: SPACE[8], padding: `${SPACE[6]}px 0`, borderTop: `1px solid ${T.grayLight}` }}>
            <div role="cell" style={cell}>{ordinal(r.number)}</div>
            <div role="cell" style={cell}>{fmtDate(r.due_date)}</div>
            <div role="cell" style={cell}>{r.interest ? fmtMoney(r.interest, currency) : ABSENT}</div>
            <div role="cell" style={cell}>{r.principal ? fmtMoney(r.principal, currency) : ABSENT}</div>
            <div role="cell" style={{ ...TYPE.rowName, color: T.ink }}>{fmtMoney(r.payment, currency)}</div>
          </div>
        );
      })}
    </div>
  );
}

const Total = ({ label, value, dataSpec }) => (
  <div data-spec={dataSpec} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[12] }}>
    <span style={{ ...TYPE.rowText, color: T.inkLight }}>{label}</span>
    <span style={{ ...MONEY_SIZES.row, color: T.ink }}>{value}</span>
  </div>
);

/**
 * Prévia (CC8 bate / CC9 não bate / CC10 P11 / R-CC4 sem dados): lê E3 como vem. O aviso de “não bate” trava o cadastro
 * até a pessoa escolher “Usar a do contrato” ou “Corrigir a taxa” (a tela de quem chama bloqueia o botão). O texto sai de
 * `debtMessages` (A4.1); P11 só com `LAST_INSTALLMENT_DIVERGES`.
 */
export function CompletePreview({ preview, state, name, currency, onUseContract, onFixRate }) {
  const loading = preview.status === "loading" || preview.status === "idle";
  if (loading) return <div role="status" aria-busy="true" aria-label={CALCULATING} style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}><SkelBlock height={SPACE[24] * 2} /><SkelBlock height={SPACE[24] * 4} /></div>;
  if (preview.status === "error") return <SectionError message="Não foi possível calcular agora." onRetry={preview.reload} />;
  const data = preview.data;
  if (data.calculation?.status === "insufficient_data" || !data.schedule) {
    return <InfoBox dataSpec="CC-R-CC4" role="status">{INSUFFICIENT_DATA_TEXT}</InfoBox>;
  }
  const check = data.payment_check;
  const mismatch = check && check.matches === false;
  const chosenContract = state.paymentSource === "contract";
  const diverges = Boolean(hasWarning(data.calculation, "LAST_INSTALLMENT_DIVERGES"));
  const divergeLines = diverges ? warningLines(hasWarning(data.calculation, "LAST_INSTALLMENT_DIVERGES"), { currency }) : null;
  const mismatchLines = mismatch ? warningLines({ code: "PAYMENT_MISMATCH", params: { informed: check.informed, calculated: check.calculated, implied_rate: check.implied_rate } }, { currency }) : null;
  const delta = diverges ? null : lastInstallmentDelta(data.schedule.rows);
  const totals = data.schedule.totals;
  const remaining = data.remaining;
  const subtitle = [name, amortizationLabel(state.amortization), fmtRate(rateWire(state), { style: "long" })].filter((p) => p && p !== ABSENT).join(" · ");
  return (
    <div data-spec="CC8" style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <span style={{ ...TYPE.support, color: T.inkGhost }}>{subtitle}</span>
      {check?.matches ? <InfoBox dataSpec="CC8-seal" tone="green" role="status">{`A parcela do contrato bate com a calculada: ${fmtMoney(check.calculated, currency)}.`}</InfoBox> : null}
      {mismatch ? (
        <>
          <span style={{ ...TYPE.rowName, color: T.ink }}>{`Parcela do contrato digitada: ${fmtMoney(check.informed, currency)}`}</span>
          <InfoBox dataSpec="CC9" tone="amber" role="alert">
            {(mismatchLines ?? []).map((line) => <span key={line}>{line}</span>)}
            <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE[8], marginTop: SPACE[6] }}>
              <Btn variant={chosenContract ? "dark" : "outGray"} size="md" aria-pressed={chosenContract} onClick={onUseContract}>Usar a do contrato</Btn>
              <Btn variant="outGray" size="md" onClick={onFixRate}>Corrigir a taxa</Btn>
            </div>
          </InfoBox>
          {chosenContract ? null : <span style={{ ...TYPE.support, color: T.inkGhost }}>Enquanto não escolher, o botão de cadastrar espera.</span>}
        </>
      ) : null}
      {diverges && divergeLines ? <InfoBox dataSpec="CC10" tone="amber" role="status">{divergeLines.join(" ")}</InfoBox> : null}
      <ScheduleTable rows={data.schedule.rows} currency={currency} diverges={diverges} />
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6], borderTop: `1px solid ${T.grayLight}`, paddingTop: SPACE[10] }}>
        {diverges ? (
          <>
            <Total dataSpec="CC10-total" label="Total a pagar" value={fmtMoney(totals.payment, currency)} />
            <Total label="Valor emprestado" value={totals.principal ? fmtMoney(totals.principal, currency) : ABSENT} />
            <Total label="Juros do contrato" value={totals.interest ? fmtMoney(totals.interest, currency) : ABSENT} />
          </>
        ) : (
          <>
            <Total dataSpec="CC8-total" label="Total a pagar" value={remaining?.remaining_total ? fmtMoney(remaining.remaining_total, currency) : ABSENT} />
            <Total label="Falta do valor emprestado" value={remaining?.principal_outstanding ? fmtMoney(remaining.principal_outstanding, currency) : ABSENT} />
            <Total label="Juros que ainda vão correr" value={remaining?.future_interest ? fmtMoney(remaining.future_interest, currency) : ABSENT} />
          </>
        )}
      </div>
      {!diverges && totals?.interest && data.installments_paid_before > 0 ? (
        <span data-spec="CC8-contract" style={{ ...TYPE.rowMeta, color: T.inkGhost }}>
          {`Contrato inteiro: ${fmtMoney(totals.interest, currency)} de juros.`}
          {delta ? ` A última parcela é ${fmtMoney({ amount: delta.amount, currency }, currency)} ${delta.smaller ? "menor" : "maior"}: o arredondamento vai para ela.` : ""}
        </span>
      ) : null}
    </div>
  );
}
