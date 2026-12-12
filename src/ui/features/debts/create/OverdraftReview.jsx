import React from "react";

import { SPACE, T } from "../../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../../typography.js";
import { SectionError } from "../../cardHome/HubTile.jsx";
import { ABSENT, fmtDate, fmtMoney } from "../model/debtFormat.js";
import { errorMessage } from "../model/debtMessages.js";
import { LEGAL_CAP_TEXT, SCOPE_NOTE, ifNoPaymentRows, revolvingRateText, typedRateText } from "../model/revolvingModel.js";
import { INSUFFICIENT_DATA_TEXT, moneyWire, readMoney, readPercent } from "./createModel.js";
import { InfoBox } from "./fields.jsx";

const CALCULATING = "Calculando…";
const TOO_OLD = "Use um saldo dos últimos 2 anos";

function Line({ label, value, onPress, strong = false, dataSpec }) {
  const body = (
    <>
      <span style={{ ...TYPE.rowText, color: T.inkLight, minWidth: 0 }}>{label}</span>
      <span style={{ ...(strong ? MONEY_SIZES.row : TYPE.rowName), color: T.ink, textAlign: "right", whiteSpace: "nowrap", flex: "none" }}>{value}</span>
    </>
  );
  const style = { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[12], width: "100%", padding: `${SPACE[8]}px 0`, border: 0, background: "transparent", textAlign: "left" };
  return onPress ? <button type="button" data-spec={dataSpec} onClick={onPress} style={{ ...style, cursor: "pointer" }}>{body}</button> : <div data-spec={dataSpec} style={style}>{body}</div>;
}

/**
 * Revisão do cheque especial: o que foi digitado (cada linha leva ao passo dela) e, vindo da prévia E3, o saldo de hoje
 * e o “sem pagar nada” em 3, 6 e 12 meses. Sem taxa (“Não sei”) a prévia não traz bloco: a dívida fica declarada e a
 * tela diz isso, sem inventar juros. Ausência é “—”, nunca zero.
 */
export function OverdraftReview({ state, preview, isMobile, currency, onGoTo }) {
  const loading = preview.status === "loading" || preview.status === "idle";
  const data = preview.status === "ready" ? preview.data : null;
  const block = data?.revolving ?? null;
  const typed = readMoney(state.balanceText, currency);
  const typedBalance = typed.status === "ok" ? fmtMoney(moneyWire(typed.value, currency), currency) : ABSENT;
  // O servidor devolveu declarada com a taxa digitada: ela não foi usada e não aparece como se fosse.
  const notCalculated = Boolean(data) && !block && !state.dontKnowRate;
  const rate = state.dontKnowRate ? "sem taxa" : block ? revolvingRateText(block) : notCalculated ? "não calculados" : typedRateText(readPercent(state.rateText));
  const name = state.name.trim();
  const who = state.counterparty.trim();
  const calc = (value) => (loading ? CALCULATING : value);
  const rows = ifNoPaymentRows(block, currency);
  return (
    <div data-spec="OD-review" style={{ display: "flex", flexDirection: "column", gap: isMobile ? SPACE[12] : SPACE[4] }}>
      <Line label="Dívida" value={who ? `${name} · ${who}` : name} onPress={() => onGoTo("name")} />
      <Line label={`Deve em ${fmtDate(state.balanceDate)}`} value={typedBalance} onPress={() => onGoTo("overdraft")} strong />
      <Line label="Juros" value={rate} onPress={() => onGoTo("overdraft")} />
      {block ? (
        <>
          <Line dataSpec="OD-balance-today" label="Saldo hoje" value={calc(fmtMoney(block.balance_today, currency))} strong />
          <div data-spec="OD-if-no-payment" style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
            <span style={{ ...TYPE.support, color: T.inkLight }}>Sem pagar nada, a dívida chega a</span>
            {rows.map((r) => <Line key={r.key} label={`${r.label} · ${r.date}`} value={r.value} strong />)}
          </div>
          {block.rate_above_legal_cap ? <InfoBox tone="amber" dataSpec="OD-legal-cap">{LEGAL_CAP_TEXT}</InfoBox> : null}
          <span style={{ ...TYPE.support, color: T.inkGhost }}>{SCOPE_NOTE}</span>
        </>
      ) : notCalculated ? (
        <InfoBox dataSpec="OD-not-calculated">{INSUFFICIENT_DATA_TEXT}</InfoBox>
      ) : data ? (
        <InfoBox dataSpec="OD-declared">Sem a taxa, o Fincla guarda o saldo que você informou e não calcula os juros. Dá para informar a taxa depois, no detalhe da dívida.</InfoBox>
      ) : null}
      {preview.status === "error" ? (
        // Saldo velho demais (`too_old`): a frase do campo, não o erro genérico.
        errorMessage(preview.error.cause ?? preview.error).text === TOO_OLD
          ? <InfoBox tone="amber" dataSpec="OD-too-old" role="alert">{TOO_OLD}</InfoBox>
          : <SectionError message="Não foi possível calcular agora." onRetry={preview.retry} compact />
      ) : null}
    </div>
  );
}
