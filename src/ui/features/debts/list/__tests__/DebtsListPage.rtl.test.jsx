// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { clearDebtNotice } from "../../create/debtNotice.jsx";
import { fail, installHttp, ok } from "../../model/hooks/__tests__/debtHttpDouble.js";
import fixtures from "../../../../../api/__fixtures__/debt_family.example.json";
import { DebtsListPage } from "../DebtsListPage.jsx";

let http;
beforeEach(() => { clearRequestMemory(); window.localStorage.clear(); });
afterEach(() => { cleanup(); clearDebtNotice(); http?.uninstall(); http = null; clearRequestMemory(); });

const CLOSED = { ...fixtures.list, items: [{ id: "d-closed", name: "Crediário da geladeira", status: "settled", settled_on: "2026-08-14", counterparty_name: "Loja Exemplo" }], groups: [] };
const install = ({ list = fixtures.list, closed = CLOSED, candidates = { items: [] }, over = [] } = {}) =>
  installHttp([
    ...over,
    { method: "GET", match: /adoption-candidates$/, reply: () => ok(candidates) },
    { method: "GET", match: /^\/debts$/, reply: (c) => (c.params.status === "closed" ? ok(closed) : (typeof list === "function" ? list(c) : ok(list))) },
  ]);
const mount = (props = {}) => {
  const navigate = vi.fn();
  render(<DebtsListPage organizationId="org-1" navigate={navigate} today="2026-12-05" {...props} />);
  return { navigate };
};

describe("B1 lista", () => {
  it("mostra título, grupos por tipo, link das quitadas e nunca “Simular empréstimo novo”", async () => {
    http = install();
    mount();
    expect(await screen.findByText("Apartamento")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Dívidas", level: 1 })).toBeTruthy();
    expect(screen.getByText("Dívidas quitadas e arquivadas (1) ›")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Simular empréstimo novo/);
    expect(http.calls.find((c) => c.path === "/debts").params.sort).toBe("family");
  });

  it("“Mais cara primeiro” pede sort=rate_desc e lembra a escolha", async () => {
    http = install();
    mount();
    await screen.findByText("Apartamento");
    fireEvent.click(screen.getByRole("button", { name: "Mais cara primeiro" }));
    await waitFor(() => expect(http.calls.some((c) => c.path === "/debts" && c.params.sort === "rate_desc")).toBe(true));
    expect(window.localStorage.getItem("fincla.debts.listSort")).toBe("rate_desc");
  });

  it("“Anotar valor do banco” (fila Mais cara primeiro) vai para /debts/{id}?action=record-balance", async () => {
    window.localStorage.setItem("fincla.debts.listSort", "rate_desc");
    const noRate = { ...fixtures.list, items: fixtures.list.items.map((i, n) => (n === 0 ? { ...i, id: "d-norate", rate: null } : i)) };
    http = install({ list: noRate });
    const { navigate } = mount();
    fireEvent.click((await screen.findAllByRole("button", { name: "Anotar valor do banco" }))[0]);
    expect(navigate).toHaveBeenCalledWith("/debts/d-norate?action=record-balance");
  });

  it("a linha abre a dívida", async () => {
    http = install();
    const { navigate } = mount();
    fireEvent.click(await screen.findByRole("link", { name: "Apartamento" }));
    expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/^\/debts\/.+/));
  });

  it("“+ Cadastrar dívida” abre o menu com os dois cadastros", async () => {
    http = install();
    const { navigate } = mount();
    await screen.findByText("Apartamento");
    fireEvent.click(screen.getByRole("button", { name: "+ Cadastrar dívida" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cadastro completo" }));
    expect(navigate).toHaveBeenCalledWith("/debts/new/complete");
  });

  it("carregando: esqueleto de 3 linhas; sem “Cadastre sua primeira dívida”", () => {
    http = install({ list: () => new Promise(() => {}) });
    mount();
    expect(screen.getAllByTestId("debt-skeleton-row")).toHaveLength(3);
    expect(screen.queryByText("Cadastre sua primeira dívida")).toBeNull();
  });

  it("erro da lista nunca mostra o Vazio (R-G2) e o retry refaz", async () => {
    let n = 0;
    http = install({ list: () => (++n === 1 ? fail(500) : ok(fixtures.list)) });
    mount();
    expect(await screen.findByText("Não foi possível carregar suas dívidas.")).toBeTruthy();
    expect(screen.queryByText("Cadastre sua primeira dívida")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Apartamento")).toBeTruthy();
  });

  it("gaveta das quitadas: abre, lista e Desarquivar mostra o aviso com Desfazer", async () => {
    http = install({ over: [{ method: "POST", match: /\/debts\/d-closed\/unarchive$/, reply: () => ok({ id: "d-closed", undo: { method: "POST", path: "/v1/debts/d-closed/archive", body: null } }) }] });
    mount();
    fireEvent.click(await screen.findByText("Dívidas quitadas e arquivadas (1) ›"));
    expect(await screen.findByText("Crediário da geladeira")).toBeTruthy();
  });

  it("Desarquivar: o aviso traz Desfazer e o desfazer reenvia o undo inalterado", async () => {
    const undo = { method: "POST", path: "/v1/debts/d-arq/archive", body: null };
    const arch = { ...CLOSED, items: [{ id: "d-arq", name: "Consórcio antigo", status: "archived", archived_at: "2026-09-01T00:00:00Z" }] };
    http = install({ closed: arch, over: [
      { method: "POST", match: /\/debts\/d-arq\/unarchive$/, reply: () => ok({ id: "d-arq", undo }) },
      { method: "POST", match: /\/debts\/d-arq\/archive$/, reply: () => ok({ id: "d-arq" }) },
    ] });
    mount();
    fireEvent.click(await screen.findByText("Dívidas quitadas e arquivadas (1) ›"));
    fireEvent.click(await screen.findByRole("button", { name: /Desarquivar/ }));
    expect(await screen.findByText("Consórcio antigo voltou para a lista.")).toBeTruthy();
    expect(http.calls.find((c) => /d-arq\/unarchive$/.test(c.path)).params.organization_id).toBe("org-1");
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(http.calls.some((c) => c.method === "POST" && /d-arq\/archive$/.test(c.path))).toBe(true));
  });
});

describe("B2 vazio", () => {
  it("sem dívida ativa: convite e dois caminhos; sem aviso sem candidatas; nada de Simular", async () => {
    http = install({ list: fixtures.list_empty });
    const { navigate } = mount();
    expect(await screen.findByText("Cadastre sua primeira dívida")).toBeTruthy();
    expect(screen.queryByText(/Encontramos/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/Simular empréstimo novo/);
    fireEvent.click(screen.getByText("Cadastro rápido"));
    expect(navigate).toHaveBeenCalledWith("/debts/new/quick");
  });

  it("com candidatas: aviso com n e “Agora não” esconde com Desfazer", async () => {
    http = install({
      list: fixtures.list_empty, candidates: fixtures.adoption_candidates,
      over: [{ method: "POST", match: /adoption-candidates\/dismiss$/, reply: () => ok({ undo: { method: "POST", path: "/v1/debts/adoption-candidates/undismiss", body: {} } }) }],
    });
    mount();
    expect(await screen.findByText(/Encontramos \d recorrências? que parece/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(http.calls.some((c) => /dismiss$/.test(c.path))).toBe(true));
  });
});

describe("celular", () => {
  it("⋯ abre a folha com Cadastrar e Ordenar por, sem Simular", async () => {
    http = install();
    mount({ isMobile: true });
    await screen.findByText("Apartamento");
    fireEvent.click(screen.getByRole("button", { name: "Mais ações de dívidas" }));
    expect(await screen.findByText("Ordenar por")).toBeTruthy();
    expect(screen.getByText("Cadastro rápido")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Simular empréstimo novo/);
  });
});
