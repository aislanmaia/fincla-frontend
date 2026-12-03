import { render } from "@testing-library/react";
import { vi } from "vitest";

import { installHttp } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { CardDetailFrame } from "../../cardDetail/CardDetailPage.jsx";
import { ORG, PUB, ledgerRoutes } from "./ledgerFixture.js";

/** Monta a moldura do cartão na aba Extrato, sobre os hooks reais e a API dublada no nível HTTP. `url` = a busca da URL de entrada. */
export function mountLedger({ url = "", routes, props = {}, wrap = (node) => node } = {}) {
  window.history.replaceState({}, "", `/cards/${PUB}/transactions`);
  const http = installHttp(ledgerRoutes(routes));
  const navigate = vi.fn();
  const utils = render(wrap(<CardDetailFrame cardPublicId={PUB} tab="ledger" year={null} month={null} navigate={navigate} search={Object.fromEntries(new URLSearchParams(url))} organizationId={ORG} onNewItem={vi.fn()} onNewCardRefund={vi.fn()}
    {...props} />));
  // O que foi pedido ao servidor (hook real sobre o dublê HTTP): ids excluídos e trash_ids restaurados, na ordem.
  const deleted = () => http.calls.filter((c) => c.method === "DELETE").map((c) => Number(c.path.split("/").pop()));
  const restored = () => http.calls.filter((c) => c.method === "POST" && /\/restore$/.test(c.path)).map((c) => c.path.split("/")[3]);
  return { http, navigate, deleted, restored, ...utils };
}
export const text = (el) => el.textContent.replace(/ /g, " ");
