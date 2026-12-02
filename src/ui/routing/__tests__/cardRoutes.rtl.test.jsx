// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, Outlet } from "@tanstack/react-router";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// How many times each marker was mounted (the frame must survive a change of tab).
const mounts = vi.hoisted(() => ({}));

// The real `App` is not under test here: a stand-in provides the page map the routes read, one marker per segment.
vi.mock("../../App.jsx", async () => {
  const { FinclaPageContext } = await import("../finclaPageContext.jsx");
  const { useParams, useSearch } = await import("@tanstack/react-router");
  const { useLocation } = await import("@tanstack/react-router");
  const { cardTabFromPathname } = await import("../cardNav.js");
  const { useEffect } = await import("react");
  const Marker = ({ name }) => {
    const params = useParams({ strict: false });
    const search = useSearch({ strict: false });
    const { pathname } = useLocation();
    useEffect(() => { mounts[name] = (mounts[name] ?? 0) + 1; }, [name]);
    return <div data-testid="page" data-name={name} data-tab={cardTabFromPathname(pathname) ?? ""} data-params={JSON.stringify(params)} data-search={JSON.stringify(search)} />;
  };
  // The three tabs are ONE page (the frame) in the app's page map; `tab` is read from the path.
  const pages = Object.fromEntries(["cards", "cardDetail", "cardInvoiceReconciliation"].map((name) => [name, <Marker key={name} name={name} />]));
  return { default: () => <FinclaPageContext.Provider value={{ pages }}><Outlet /></FinclaPageContext.Provider> };
});
import { finclaRouter } from "../finclaRouter.jsx";

const ID = "00000000-0000-4000-8000-000000000007";

async function open(path) {
  window.localStorage.setItem("auth_token", "token");
  const history = createMemoryHistory({ initialEntries: [path] });
  finclaRouter.update({ ...finclaRouter.options, history });
  await finclaRouter.load();
  render(<RouterProvider router={finclaRouter} />);
  await act(async () => { await finclaRouter.load(); });
  return {
    history,
    go: (to, extra = {}) => act(async () => { await finclaRouter.navigate({ to, ...extra }); }),
    back: () => act(async () => { history.back(); }),
  };
}
/** "Não encontrado" de verdade: o ESTADO do roteador marca 404 (nenhuma casca na tela não basta: tela em branco também não tem casca). */
const expectNotFound = (label) => {
  expect(shown(), label).toBeNull();
  expect(finclaRouter.state.matches.some((m) => m.status === "notFound") || finclaRouter.state.statusCode === 404, `${label}: o roteador não marcou 404`).toBe(true);
};
const shown = () => screen.queryByTestId("page")?.dataset.name ?? null;
const shownSearch = () => JSON.parse(screen.getByTestId("page").dataset.search);

beforeEach(() => { window.localStorage.clear(); for (const k of Object.keys(mounts)) delete mounts[k]; });
afterEach(cleanup);

describe("as quatro rotas de Cartões abrem a casca certa", () => {
  it.each([
    ["/cards", "cards"],
    [`/cards/${ID}/invoices/2026/11`, "cardDetail", "invoices"],
    [`/cards/${ID}/transactions`, "cardDetail", "ledger"],
    [`/cards/${ID}/commitments`, "cardDetail", "commitments"],
    [`/cards/${ID}/reconcile`, "cardInvoiceReconciliation", ""],
  ])("%s", async (path, name, tab = "") => {
    await open(path);
    expect(shown()).toBe(name);
    expect(screen.getByTestId("page").dataset.tab).toBe(tab);
  });

  it("/cards/{id} sozinho não é tela", async () => {
    await open(`/cards/${ID}`);
    expectNotFound("/cards/{id}");
  });

  it("o cartão da rota é o public_id (D24): id que não é uuid é rota inexistente, nas três abas", async () => {
    for (const path of ["/cards/7/invoices/2026/11", "/cards/7/transactions", "/cards/7/commitments"]) {
      cleanup();
      await open(path);
      expectNotFound(path);
    }
  });

  it("fatura com mês impossível não abre", async () => {
    await open(`/cards/${ID}/invoices/2026/13`);
    expectNotFound("mês 13");
  });

  it("a rota do Extrato por fatura (.../invoices/y/m/transactions) saiu", async () => {
    await open(`/cards/${ID}/invoices/2026/11/transactions`);
    expectNotFound("rota por fatura do Extrato");
  });
});

describe("trocar de aba troca a rota, e voltar do navegador volta de aba", () => {
  it("Faturas → Extrato → Compromissos e de volta, na ordem inversa", async () => {
    const app = await open(`/cards/${ID}/invoices/2026/11`);
    const tab = () => screen.getByTestId("page").dataset.tab;
    await app.go(`/cards/${ID}/transactions`);
    expect(tab()).toBe("ledger");
    await app.go(`/cards/${ID}/commitments`);
    expect(tab()).toBe("commitments");
    await app.back();
    expect(tab()).toBe("ledger");
    await app.back();
    expect(tab()).toBe("invoices");
    expect(finclaRouter.state.location.pathname).toBe(`/cards/${ID}/invoices/2026/11`);
  });
});

describe("a moldura do cartão fica montada ao trocar de aba", () => {
  it("Faturas → Extrato → Compromissos → Faturas de outro mês: 1 montagem; ir e voltar com o histórico também", async () => {
    const app = await open(`/cards/${ID}/invoices/2026/11`);
    await app.go(`/cards/${ID}/transactions`);
    await app.go(`/cards/${ID}/commitments`);
    await app.go(`/cards/${ID}/invoices/2026/10`);
    await app.back();
    await app.back();
    expect(mounts.cardDetail).toBe(1);
  });

  it("sair do cartão e voltar monta de novo (a moldura não sobrevive fora do cartão)", async () => {
    const app = await open(`/cards/${ID}/transactions`);
    await app.go("/cards");
    await app.go(`/cards/${ID}/transactions`);
    expect(mounts.cardDetail).toBe(2);
  });
});

describe("parâmetros de busca chegam às telas", () => {
  it("Extrato: fatura, categoria, semana, busca e linha em destaque", async () => {
    const cat = "00000000-0000-4000-8000-0000000000aa";
    await open(`/cards/${ID}/transactions?fc_inv=2026-11&fc_lcat=${cat}&fc_wk=2026-11-09..2026-11-15&fc_q=Drogasil&fc_row=88`);
    expect(shown()).toBe("cardDetail");
    expect(shownSearch()).toEqual({ fc_inv: "2026-11", fc_lcat: cat, fc_wk: "2026-11-09..2026-11-15", fc_q: "Drogasil", fc_row: "88" });
  });

  it("tela inicial: ?card= escolhe o cartão", async () => {
    await open(`/cards?card=${ID}`);
    expect(shown()).toBe("cards");
    expect(shownSearch()).toEqual({ card: ID });
  });
});
