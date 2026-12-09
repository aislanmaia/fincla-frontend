// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Landmark } from "lucide-react";

// O `App` real não está sob teste: um substituto desenha só o `<Outlet/>` da casca, onde as rotas de Dívidas entram.
vi.mock("../../../../App.jsx", async () => {
  const { Outlet } = await import("@tanstack/react-router");
  return { default: () => <Outlet /> };
});
// As páginas são de U4/U5: aqui só um marcador com as props que a rota entrega.
vi.mock("../../../../pages/DebtsPage.jsx", () => ({ DebtsPage: () => <div data-testid="page" data-name="debts" /> }));
vi.mock("../../../../pages/DebtDetailPage.jsx", () => ({ DebtDetailPage: ({ debtId }) => <div data-testid="page" data-name="debtDetail" data-debt={debtId} /> }));
vi.mock("../../../../pages/DebtCreatePage.jsx", () => ({ DebtCreatePage: ({ mode }) => <div data-testid="page" data-name="debtCreate" data-mode={mode} /> }));

import { finclaRouter } from "../../../../routing/finclaRouter.jsx";
import { AUTH_ROUTE_SEGMENTS, isAuthRouteSegment } from "../../../../routing/appSegments.js";
import { SIDEBAR_NAV } from "../../../../layouts/Sidebar.jsx";
import { mobileTopConfig, mobileTopMode } from "../../../../layouts/mobileRoutes.js";
import { MobileTopBar } from "../../../../layouts/MobileTopBar.jsx";

async function open(path) {
  window.localStorage.setItem("auth_token", "token");
  const history = createMemoryHistory({ initialEntries: [path] });
  finclaRouter.update({ ...finclaRouter.options, history });
  await finclaRouter.load();
  render(<RouterProvider router={finclaRouter} />);
  await act(async () => { await finclaRouter.load(); });
}
const shown = () => screen.queryByTestId("page");
const routerSaysNotFound = () => finclaRouter.state.matches.some((m) => m.status === "notFound") || finclaRouter.state.statusCode === 404;

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("rotas de Dívidas", () => {
  it("“debts” é um segmento autenticado (destaque do menu, navTo, retorno pós-login)", () => {
    expect(AUTH_ROUTE_SEGMENTS).toContain("debts");
    expect(isAuthRouteSegment("debts")).toBe(true);
  });

  it("/debts abre a Lista", async () => {
    await open("/debts");
    expect(shown()?.dataset.name).toBe("debts");
  });

  it("/debts/$debtId abre o Detalhe com o id da rota", async () => {
    await open("/debts/0b9f6d2e-5a1c-4c7e-9f00-1234567890ab");
    expect(shown()?.dataset.name).toBe("debtDetail");
    expect(shown()?.dataset.debt).toBe("0b9f6d2e-5a1c-4c7e-9f00-1234567890ab");
  });

  it.each([["quick"], ["complete"]])("/debts/new/%s abre o cadastro nesse modo", async (mode) => {
    await open(`/debts/new/${mode}`);
    expect(shown()?.dataset.name).toBe("debtCreate");
    expect(shown()?.dataset.mode).toBe(mode);
  });

  it("/debts/new sozinho e /debts/new/<outro> não são tela (nunca viram uma dívida de id “new”)", async () => {
    for (const path of ["/debts/new", "/debts/new/other"]) {
      cleanup();
      await open(path);
      expect(shown(), path).toBeNull();
      expect(routerSaysNotFound(), path).toBe(true);
    }
  });

  it("sem sessão, a rota pede login (mesma guarda das outras telas autenticadas)", async () => {
    window.localStorage.clear();
    const history = createMemoryHistory({ initialEntries: ["/debts"] });
    finclaRouter.update({ ...finclaRouter.options, history });
    await act(async () => { await finclaRouter.load(); });
    render(<RouterProvider router={finclaRouter} />);
    await act(async () => { await finclaRouter.load(); });
    expect(shown()).toBeNull();
  });
});

describe("menu lateral e “Mais”", () => {
  it("“Dívidas” fica em GESTÃO, logo depois de Cartões, com um ícone que já existe (Landmark)", () => {
    const ids = SIDEBAR_NAV.map((i) => i.id ?? `§${i.sec}`);
    const gestao = ids.indexOf("§GESTÃO");
    const next = ids.indexOf("§CONFIGURAÇÕES");
    const debts = ids.indexOf("debts");
    expect(debts).toBe(ids.indexOf("cards") + 1);
    expect(debts).toBeGreaterThan(gestao);
    expect(debts).toBeLessThan(next);
    const item = SIDEBAR_NAV[debts];
    expect(item.label).toBe("Dívidas");
    expect(item.Icon).toBe(Landmark);
  });
});

describe("topo do celular", () => {
  it("/debts é tela principal “Dívidas”", () => {
    expect(mobileTopConfig("/debts")).toEqual({ kind: "main", title: "Dívidas" });
  });

  it("D-M1: o Detalhe é tela de dentro com “‹ Dívidas” e título grande (o nome vem da página)", () => {
    const config = mobileTopConfig("/debts/d-1");
    expect(config).toMatchObject({ kind: "inner", largeTitle: true, back: { label: "Dívidas", to: "/debts" } });
    expect(mobileTopMode(config)).toBe("compact");
  });

  it("o cadastro (rápido e completo) é tela de dentro que volta para a Lista", () => {
    for (const path of ["/debts/new/quick", "/debts/new/complete"]) {
      expect(mobileTopConfig(path), path).toMatchObject({ kind: "inner", back: { to: "/debts" } });
      expect(mobileTopConfig(path).largeTitle, path).toBeFalsy();
    }
  });
});

describe("<MobileTopBar> com título grande (D-M1)", () => {
  const scroller = (top = 0) => {
    const el = document.createElement("div");
    el.scrollTo = vi.fn();
    Object.defineProperty(el, "scrollTop", { value: top, writable: true, configurable: true });
    return el;
  };
  const scrollTo = (el, top) => act(() => { el.scrollTop = top; el.dispatchEvent(new Event("scroll")); });
  const config = { kind: "inner", title: "Financiamento do carro", largeTitle: true, back: { label: "Dívidas", run: () => {} } };

  it("a barra com “‹ Dívidas” está sempre lá, mas o nome só sobe para ela depois de rolar", () => {
    const el = scroller();
    render(<MobileTopBar config={config} scrollEl={el} />);
    expect(screen.getByTestId("mobile-top-bar")).toHaveAttribute("data-compact", "true");
    expect(screen.getByRole("button", { name: /Dívidas/ })).toBeInTheDocument();
    const title = screen.getByTestId("top-bar-title");
    expect(title).toHaveAttribute("aria-hidden", "true");
    expect(title.style.visibility).toBe("hidden");
    scrollTo(el, 80);
    expect(screen.getByTestId("top-bar-title")).not.toHaveAttribute("aria-hidden");
    expect(screen.getByTestId("top-bar-title").style.visibility).toBe("visible");
    scrollTo(el, 0);
    expect(screen.getByTestId("top-bar-title")).toHaveAttribute("aria-hidden", "true");
  });

  it("tela de dentro sem título grande continua com o título desde o início", () => {
    render(<MobileTopBar config={{ ...config, largeTitle: false, title: "Fatura" }} scrollEl={scroller()} />);
    expect(screen.getByTestId("top-bar-title")).not.toHaveAttribute("aria-hidden");
    expect(screen.getByText("Fatura")).toBeVisible();
  });
});
