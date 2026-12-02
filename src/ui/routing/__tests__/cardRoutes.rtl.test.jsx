// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, Outlet } from "@tanstack/react-router";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The real `App` is not under test here: a stand-in provides the page map the routes read, one marker per segment.
vi.mock("../../App.jsx", async () => {
  const { FinclaPageContext } = await import("../finclaPageContext.jsx");
  const { useParams, useSearch } = await import("@tanstack/react-router");
  const Marker = ({ name }) => {
    const params = useParams({ strict: false });
    const search = useSearch({ strict: false });
    return <div data-testid="page" data-name={name} data-params={JSON.stringify(params)} data-search={JSON.stringify(search)} />;
  };
  const pages = Object.fromEntries(["cards", "cardInvoices", "cardLedger", "cardCommitments"].map((name) => [name, <Marker key={name} name={name} />]));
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
const shown = () => screen.queryByTestId("page")?.dataset.name ?? null;
const shownSearch = () => JSON.parse(screen.getByTestId("page").dataset.search);

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("as quatro rotas de Cartões abrem a casca certa", () => {
  it.each([
    ["/cards", "cards"],
    [`/cards/${ID}/invoices/2026/11`, "cardInvoices"],
    [`/cards/${ID}/transactions`, "cardLedger"],
    [`/cards/${ID}/commitments`, "cardCommitments"],
  ])("%s", async (path, name) => {
    await open(path);
    expect(shown()).toBe(name);
  });

  it("o cartão da rota é o public_id (D24): id que não é uuid é rota inexistente, nas três abas", async () => {
    for (const path of ["/cards/7/invoices/2026/11", "/cards/7/transactions", "/cards/7/commitments"]) {
      cleanup();
      await open(path);
      expect(shown(), path).toBeNull();
    }
  });

  it("fatura com mês impossível não abre", async () => {
    await open(`/cards/${ID}/invoices/2026/13`);
    expect(shown()).toBeNull();
  });

  it("a rota do Extrato por fatura (.../invoices/y/m/transactions) saiu", async () => {
    await open(`/cards/${ID}/invoices/2026/11/transactions`);
    expect(shown()).toBeNull();
  });
});

describe("trocar de aba troca a rota, e voltar do navegador volta de aba", () => {
  it("Faturas → Extrato → Compromissos e de volta, na ordem inversa", async () => {
    const app = await open(`/cards/${ID}/invoices/2026/11`);
    await app.go(`/cards/${ID}/transactions`);
    expect(shown()).toBe("cardLedger");
    await app.go(`/cards/${ID}/commitments`);
    expect(shown()).toBe("cardCommitments");
    await app.back();
    expect(shown()).toBe("cardLedger");
    await app.back();
    expect(shown()).toBe("cardInvoices");
    expect(finclaRouter.state.location.pathname).toBe(`/cards/${ID}/invoices/2026/11`);
  });
});

describe("parâmetros de busca chegam às telas", () => {
  it("Extrato: fatura, categoria, semana, busca e linha em destaque", async () => {
    const cat = "00000000-0000-4000-8000-0000000000aa";
    await open(`/cards/${ID}/transactions?fc_inv=2026-11&fc_lcat=${cat}&fc_wk=2026-11-09..2026-11-15&fc_q=Drogasil&fc_row=88`);
    expect(shown()).toBe("cardLedger");
    expect(shownSearch()).toEqual({ fc_inv: "2026-11", fc_lcat: cat, fc_wk: "2026-11-09..2026-11-15", fc_q: "Drogasil", fc_row: "88" });
  });

  it("tela inicial: ?card= escolhe o cartão", async () => {
    await open(`/cards?card=${ID}`);
    expect(shown()).toBe("cards");
    expect(shownSearch()).toEqual({ card: ID });
  });
});
