import React, { useEffect, useRef } from "react";

import { Btn } from "../../../components/primitives.jsx";
import { SkelBlock } from "../../../components/Skeleton.jsx";
import { SegmentedControl } from "../../../components/SegmentedControl.jsx";
import { SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { SectionError } from "../../cardHome/HubTile.jsx";
import { Field, InfoBox, OptionList } from "./fields.jsx";

/**
 * CR5 / CC6 (conta): “De onde sai a parcela?” com as contas ativas (sem saldo ao lado) e “Quando vencer”.
 * `accounts` vem de `useAccountsForPayment`; erro e vazio têm a frase da SPEC (B4 §5).
 */
export function AccountStep({ accounts, accountId, onAccount, settlementMode, onSettlementMode, isMobile, error, onCreateAccount, dataSpec = "CR5", confirmLabel = null, label = null }) {
  const { status, options, retry } = accounts;
  const onAccountRef = useRef(onAccount);
  onAccountRef.current = onAccount;
  useEffect(() => {
    if (status === "ready" && options.length === 1 && !accountId) {
      onAccountRef.current?.(options[0].id);
    }
  }, [status, options, accountId]);

  let list;
  if (status === "loading" || status === "idle") {
    list = <div aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}><SkelBlock height={SPACE[24] * 2} /><SkelBlock height={SPACE[24] * 2} /></div>;
  } else if (status === "error") {
    list = <SectionError message="Não foi possível carregar as contas." onRetry={retry} />;
  } else if (options.length === 0) {
    list = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8] }}>
        <span style={{ ...TYPE.rowText, color: T.inkMid }}>Cadastre uma conta antes.</span>
        <Btn variant="secondary" size="lg" onClick={onCreateAccount}>Criar conta</Btn>
      </div>
    );
  } else {
    list = <OptionList ariaLabel="Conta de onde sai a parcela" value={accountId} onChange={onAccount} options={options.map((a) => ({ key: a.id, label: a.name, hint: a.institution ?? null }))} />;
  }
  return (
    <div data-spec={dataSpec} style={{ display: "flex", flexDirection: "column", gap: SPACE[16] }}>
      {label ? (
        <Field label={label} error={error}>{list}</Field>
      ) : (
        <>
          {list}
          {error ? <span role="alert" style={{ ...TYPE.support, color: T.redDeep }}>{error}</span> : null}
        </>
      )}
      <Field label="Quando vencer">
        <SegmentedControl ariaLabel="Quando vencer" size={isMobile ? "mobile" : "desktop"} value={settlementMode} onChange={onSettlementMode}
          options={[{ value: "auto", label: "Baixa sozinha" }, { value: "confirm", label: confirmLabel ?? (isMobile ? "Confirmo cada uma" : "Confirmo cada pagamento") }]} />
      </Field>
      <InfoBox>{isMobile ? "“Baixa sozinha”: no vencimento vira saída paga dessa conta." : "“Baixa sozinha”: no dia do vencimento a parcela vira saída paga dessa conta. Como as recorrências."}</InfoBox>
    </div>
  );
}
