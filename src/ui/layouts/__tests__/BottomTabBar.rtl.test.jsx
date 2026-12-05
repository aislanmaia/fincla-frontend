// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { smallTouchTargets } from "../../../test/touchTargets.js";
import { BottomTabBar } from "../BottomTabBar.jsx";
import { SIDEBAR_NAV } from "../Sidebar.jsx";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

afterEach(cleanup);

function setup(page = "dashboard", extra = {}) {
  const onNav = vi.fn();
  const onNew = vi.fn();
  render(<BottomTabBar page={page} onNav={onNav} onNew={onNew} user={{ first_name: "Rafael" }} {...extra} />);
  return { onNav, onNew, nav: screen.getByRole("navigation", { name: "Navegação principal" }) };
}

describe("<BottomTabBar>", () => {
  it("shows, in this order: Início, Transações, + (Nova transação), Planejar, Mais", () => {
    const { nav } = setup();
    const labels = within(nav).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(labels).toEqual(["Início", "Transações", "Nova transação", "Planejar", "Mais"]);
  });

  it("marks the current screen with aria-current and only it", () => {
    const { nav } = setup("transactions");
    const current = within(nav).getAllByRole("button").filter((b) => b.getAttribute("aria-current") === "page");
    expect(current.map((b) => b.textContent)).toEqual(["Transações"]);
  });

  it("marks Mais when the current screen lives inside Mais (e.g. cards)", () => {
    const { nav } = setup("cards");
    expect(within(nav).getByRole("button", { name: "Mais" })).toHaveAttribute("aria-current", "page");
  });

  it("routes Início, Transações and Planejar through onNav; + opens the new transaction", () => {
    const { nav, onNav, onNew } = setup();
    fireEvent.click(within(nav).getByRole("button", { name: "Transações" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Planejar" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Início" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Nova transação" }));
    expect(onNav.mock.calls.map((c) => c[0])).toEqual(["transactions", "planning", "dashboard"]);
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it("Mais opens a sheet listing EVERY sidebar item that is not in the bar (including Perfil), in sidebar order", () => {
    const { nav } = setup();
    fireEvent.click(within(nav).getByRole("button", { name: "Mais" }));
    const sheet = screen.getByRole("dialog", { name: "Mais" });
    const inBar = new Set(["dashboard", "transactions", "planning"]);
    const expected = SIDEBAR_NAV.filter((i) => i.id && !inBar.has(i.id)).map((i) => i.label);
    expect(expected).toContain("Perfil");
    const listed = within(sheet).getAllByTestId("more-item").map((el) => el.textContent);
    expect(listed).toEqual(expected);
  });

  it("choosing an item in Mais navigates and closes the sheet", () => {
    vi.useFakeTimers();
    const { nav, onNav } = setup();
    fireEvent.click(within(nav).getByRole("button", { name: "Mais" }));
    fireEvent.click(screen.getByRole("button", { name: "Cartões" }));
    expect(onNav).toHaveBeenCalledWith("cards");
    vi.advanceTimersByTime(500);
    expect(screen.queryByRole("dialog")).toBeNull();
    vi.useRealTimers();
  });

  it("Mais also has the way out (Sair da conta)", () => {
    const { nav, onNav } = setup();
    fireEvent.click(within(nav).getByRole("button", { name: "Mais" }));
    fireEvent.click(screen.getByRole("button", { name: "Sair da conta" }));
    expect(onNav).toHaveBeenCalledWith("__logout__");
  });

  it("every control has a touch target of at least 44 px", () => {
    const { nav } = setup();
    expect(smallTouchTargets(nav)).toEqual([]);
  });

  it("selection mode replaces the bar with the selection actions", () => {
    const run = vi.fn();
    render(<BottomTabBar page="transactions" onNav={vi.fn()} onNew={vi.fn()} selectionActions={[{ key: "move", label: "Trocar categoria", onRun: run }, { key: "del", label: "Excluir", onRun: vi.fn(), danger: true }]} />);
    expect(screen.queryByRole("navigation", { name: "Navegação principal" })).toBeNull();
    const bar = screen.getByTestId("selection-actions");
    expect(within(bar).getAllByRole("button").map((b) => b.textContent)).toEqual(["Trocar categoria", "Excluir"]);
    fireEvent.click(within(bar).getByRole("button", { name: "Trocar categoria" }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("a grade 2x2 só liga quando alguma ação traz size 'xl' (sem xl a barra segue em fila); a grade respeita disabled", () => {
    const run = vi.fn();
    const { rerender } = render(<BottomTabBar page="transactions" onNav={vi.fn()} onNew={vi.fn()} selectionActions={[{ key: "a", label: "Um", onRun: run }, { key: "b", label: "Dois", onRun: vi.fn() }]} />);
    let bar = screen.getByTestId("selection-actions");
    expect(bar.getAttribute("data-layout")).toBeNull();
    expect(bar.style.display).toBe("flex");
    rerender(<BottomTabBar page="transactions" onNav={vi.fn()} onNew={vi.fn()} selectionActions={[{ key: "a", size: "xl", label: "Um", onRun: run }, { key: "b", size: "xl", label: "Dois", disabled: true, onRun: vi.fn() }]} />);
    bar = screen.getByTestId("selection-actions");
    expect(bar.getAttribute("data-layout")).toBe("grid");
    expect(bar.style.display).toBe("grid");
    const two = within(bar).getByRole("button", { name: "Dois" });
    expect(two.disabled).toBe(true);
    expect(two.style.opacity).toBe("0.48");
    fireEvent.click(two);
    fireEvent.click(within(bar).getByRole("button", { name: "Um" }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  // #384: a área "Minha conta" só entra no seletor do "Mais" quando a pessoa tem conta pessoal.
  describe("seletor de área no Mais", () => {
    const consultant = { is_consultant: true, subscription: { status: "active", features: ["multi_org_dashboard"] } };
    const openMore = (extra) => {
      setup("dashboard", { user: consultant, ...extra });
      fireEvent.click(screen.getByRole("button", { name: "Mais" }));
    };

    it("consultor com conta pessoal: oferece Área do consultor e Minha conta", () => {
      openMore({ hasPersonalArea: true });
      fireEvent.click(screen.getByRole("button", { name: /Você está em/ }));
      expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual([
        expect.stringContaining("Área do consultor"),
        expect.stringContaining("Minha conta"),
      ]);
    });

    it("consultor sem conta pessoal: o atual vira 'Assinatura' e 'Minha conta' não é oferecida", () => {
      openMore({ hasPersonalArea: false });
      expect(screen.getByText("Assinatura")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Você está em/ }));
      expect(screen.queryByRole("menuitem", { name: /Minha conta/ })).not.toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /Área do consultor/ })).toBeInTheDocument();
    });
  });
});
