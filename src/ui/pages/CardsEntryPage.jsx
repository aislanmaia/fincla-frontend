import { useLayoutEffect, useState } from "react";

import { shouldUseRealData } from "../dataMode.js";
import { DEMO_ORGANIZATION_ID, installDemoCardsApi } from "../features/cards/demo/demoCardsApi.js";

/**
 * Qual dado as telas de Cartões leem (N44): `live` = a organização real; `demo` = `mock` sem organização (respostas de exemplo);
 * `empty` = modo vazio, ou `live` sem organização (nenhum cartão, nada é gravado).
 */
export function cardsDataSource(organizationId, dataMode = "live") {
  if (shouldUseRealData(organizationId, dataMode)) return "live";
  return dataMode === "mock" ? "demo" : "empty";
}

/** A demonstração e o vazio rodam as MESMAS telas: só trocam o cliente de API, enquanto a tela está montada (nunca antes de montar). */
function DemoScope({ scenario, scope, children }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const demo = installDemoCardsApi({ scenario });
    setReady(true);
    return () => { demo.uninstall(); setReady(false); };
  }, [scenario]);
  return ready ? children(scope) : null;
}

/**
 * Entrada de Cartões: `children` recebe `{ organizationId, dataMode }` e monta a tela nova (a tela inicial ou uma das abas de dentro
 * do cartão). Com organização real nada muda; sem ela a tela lê as respostas de exemplo (`mock`) ou o vazio (`empty` / `live`).
 */
export function CardsEntryPage({ dataMode, organizationId, children }) {
  const source = cardsDataSource(organizationId, dataMode);
  if (source === "live") return children({ organizationId, dataMode });
  return (
    <DemoScope scenario={source === "demo" ? "demo" : "empty"} scope={{ organizationId: DEMO_ORGANIZATION_ID, dataMode }}>
      {children}
    </DemoScope>
  );
}
