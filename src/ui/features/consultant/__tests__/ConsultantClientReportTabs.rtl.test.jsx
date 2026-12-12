// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsultantClientReportTabs } from "../ConsultantClientReportTabs.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ConsultantClientReportTabs", () => {
  it("mantém rolagem horizontal sem criar scrollbar vertical de um pixel", () => {
    render(<ConsultantClientReportTabs active="overview" onSelect={() => {}} />);
    const tabs = screen.getByRole("tablist", { name: "Seções do relatório" });
    expect(tabs).toHaveStyle({ overflowX: "auto", overflowY: "hidden" });
  });

  it("marca a aba ativa como selecionada", () => {
    render(<ConsultantClientReportTabs active="overview" onSelect={() => {}} />);
    expect(screen.getByRole("tab", { name: "Visão geral" })).toHaveAttribute("aria-selected", "true");
  });

  it("todas as abas do relatório (Visão geral, Transações, Cartões, Categorias) estão ativas", () => {
    render(<ConsultantClientReportTabs active="overview" onSelect={() => {}} />);
    expect(screen.getByRole("tab", { name: "Visão geral" })).not.toBeDisabled();
    expect(screen.getByRole("tab", { name: /Transações/ })).not.toBeDisabled();
    expect(screen.getByRole("tab", { name: /Cartões/ })).not.toBeDisabled();
    expect(screen.getByRole("tab", { name: /Categorias/ })).not.toBeDisabled();
    expect(screen.queryByText("em breve")).not.toBeInTheDocument();
  });

  it("a quinta aba, Dívidas, vem depois de Categorias, ativa, e chama onSelect com o id", () => {
    const onSelect = vi.fn();
    render(<ConsultantClientReportTabs active="overview" onSelect={onSelect} />);
    const names = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(names).toEqual(["Visão geral", "Transações", "Cartões", "Categorias", "Dívidas"]);
    expect(screen.getByRole("tab", { name: "Dívidas" })).not.toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "Dívidas" }));
    expect(onSelect).toHaveBeenCalledWith("debts");
  });

  it("clicar numa aba ativa chama onSelect com o id", () => {
    const onSelect = vi.fn();
    render(<ConsultantClientReportTabs active="overview" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("tab", { name: /Transações/ }));
    expect(onSelect).toHaveBeenCalledWith("transactions");
  });

  it("clicar em Categorias chama onSelect com o id", () => {
    const onSelect = vi.fn();
    render(<ConsultantClientReportTabs active="overview" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("tab", { name: /Categorias/ }));
    expect(onSelect).toHaveBeenCalledWith("categories");
  });
});
