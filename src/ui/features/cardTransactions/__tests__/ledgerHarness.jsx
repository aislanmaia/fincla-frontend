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
  const deleteTransactions = vi.fn(async ({ ids }) => ({ trashIds: ids.map((id) => `trash-${id}`) }));
  const restore = vi.fn(async () => ({}));
  const utils = render(wrap(<CardDetailFrame cardPublicId={PUB} tab="ledger" year={null} month={null} navigate={navigate} search={Object.fromEntries(new URLSearchParams(url))} organizationId={ORG} onNewItem={vi.fn()} onNewCardRefund={vi.fn()}
    deleteTransactions={deleteTransactions} restore={restore} {...props} />));
  return { http, navigate, deleteTransactions, restore, ...utils };
}
export const text = (el) => el.textContent.replace(/ /g, " ");
