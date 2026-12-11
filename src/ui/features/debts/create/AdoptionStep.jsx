import React from "react";

import { Btn } from "../../../components/primitives.jsx";
import { Checkbox } from "../../../components/Checkbox.jsx";
import { SkelText } from "../../../components/Skeleton.jsx";
import { SPACE, T } from "../../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../../typography.js";
import { fmtDate, fmtMoney } from "../model/debtFormat.js";
import { candidateMeta, dayBefore } from "./createModel.js";
import { InfoBox, OptionList } from "./fields.jsx";

export const NONE_OF_THESE = "Não é nenhuma destas";
export const ADOPTION_ERROR = "Não foi possível conferir as recorrências.";

/**
 * CR6: “Essa parcela já está cadastrada como recorrência?”. Escolher é obrigatório (uma candidata ou “Não é nenhuma
 * destas”); `value`: `undefined` = não escolheu, `null` = nenhuma, string = `series_id`. Erro nunca esconde o passo:
 * mostra a frase, “Tentar de novo” e ainda deixa “Não é nenhuma destas”.
 */
export function AdoptionStep({ candidates, value, onChange, nextDue, isMobile }) {
  const { status, retry } = candidates;
  const items = status === "ready" ? (candidates.data?.items ?? []) : [];
  const options = items.map((c) => ({
    key: c.series_id,
    label: c.description,
    hint: candidateMeta(c),
    right: <span style={{ ...MONEY_SIZES.row, color: T.ink, whiteSpace: "nowrap" }}>{fmtMoney(c.amount)}</span>,
  }));
  options.push({ key: "none", label: NONE_OF_THESE });
  const chosen = value === null ? "none" : value;
  const picked = items.find((c) => c.series_id === value);
  const stops = picked ? fmtDate(picked.stops_on ?? dayBefore(nextDue)) : null;
  return (
    <div data-spec="CR6" style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <span style={{ ...TYPE.support, color: T.inkGhost }}>{isMobile ? "Para não contar duas vezes." : "Para não contar duas vezes. Achamos estas pelo valor e pelo dia, não pelo nome."}</span>
      {status === "loading" || status === "idle" ? <SkelText sample="Parcela Financeira · todo dia 5" style={{ ...TYPE.rowName }} /> : null}
      {status === "error" ? (
        <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8] }}>
          <span style={{ ...TYPE.rowText, color: T.inkMid }}>{ADOPTION_ERROR}</span>
          <Btn variant="secondary" size="lg" onClick={retry}>Tentar de novo</Btn>
        </div>
      ) : null}
      {status === "loading" || status === "idle" ? null : (
        <OptionList ariaLabel="Recorrência que já lança essa parcela" value={chosen} options={options}
          onChange={(key) => onChange(key === "none" ? null : key)} />
      )}
      {picked ? (
        <>
          {/* O BE liga as saídas já lançadas obrigatoriamente (R-A5): a caixa fica marcada e travada. */}
          <Checkbox checked disabled onChange={() => {}} label="Ligar as saídas que essa recorrência já lançou às parcelas, pela data" />
          <InfoBox>{isMobile ? `Se for, a recorrência para em ${stops} e a dívida assume a parcela.` : `A recorrência para em ${stops}, véspera da próxima parcela. Dali em diante, a dívida lança a parcela.`}</InfoBox>
        </>
      ) : null}
    </div>
  );
}
