// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { MobileChromeContext } from "../../../layouts/mobileChrome.js";
import { clearRequestMemory } from "../../cards/model/hooks/requestKey.js";
import { fail, hold, installHttp, ok } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { CardDetailFrame } from "../CardDetailPage.jsx";
import { ORG, PUB, TODAY_DATE, invoiceWire, money, routesFor } from "./cardDetailFixture.js";

let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(TODAY_DATE); });
afterEach(() => { cleanup(); http?.uninstall(); vi.useRealTimers(); });
const text = (el) => el.textContent.replace(/ /g, " ");
const chrome = () => ({ setTop: vi.fn(), setMenu: vi.fn(), setSelection: vi.fn(), setScroller: vi.fn() });
const mount = (routes, { props = {}, ctx = chrome() } = {}) => {
  http = installHttp(routes);
  const navigate = vi.fn();
  const tree = (extra = {}) => (
    <MobileChromeContext.Provider value={ctx}>
      <CardDetailFrame cardPublicId={PUB} tab="invoices" year={2026} month={11} navigate={navigate} organizationId={ORG} onReconcileInvoice={vi.fn()} isMobile {...props} {...extra} />
    </MobileChromeContext.Provider>
  );
  const view = render(tree());
  return { ctx, navigate, rerender: (extra) => view.rerender(tree(extra)) };
};
const withChanges = () => invoiceWire({ changes: { previous_available: true, previous_month: "2026-10", categories: [], items: [
  { change_type: "new", change_amount: null, description: "A", amount: money(10) }, { change_type: "removed", change_amount: null, description: "B", amount: money(20) }, { change_type: "changed_value", change_amount: money(12), description: "C", amount: money(30) },
], one_off: null } });
const routes = () => routesFor({ extra: [{ method: "GET", match: /\/invoices\/2026\/11$/, reply: () => ok(withChanges()) }] });

describe("Moldura do celular: topo nativo, abas segmentadas, sem h1", () => {
  it("registra nome e '‹ Cartões' no topo, sem h1 nem breadcrumb, e abas em segmentado", async () => {
    const { ctx, navigate } = mount(routes());
    await screen.findByTestId("invoice-panel");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    await waitFor(() => expect(ctx.setTop).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining("Principal") })));
    const top = ctx.setTop.mock.calls.map((c) => c[0]).find((t) => t?.title);
    expect(top.back.label).toBe("Cartões");
    expect(top.menuWidth).toBe(300);
    expect(top.swatch).toMatch(/^#/);
    top.back.run();
    expect(navigate).toHaveBeenCalled();
    const tabs = screen.getByRole("tablist", { name: "Abas do cartão" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Faturas", "Extrato", "Compromissos"]);
    expect(within(tabs).getByRole("tab", { name: "Faturas" }).getAttribute("aria-selected")).toBe("true");
  });

  it("o '⋯' do topo leva os itens da aba aberta; 'Ajustes do cartão' abre a folha", async () => {
    const { ctx } = mount(routes());
    await screen.findByTestId("invoice-panel");
    await waitFor(() => expect(ctx.setMenu.mock.calls.some((c) => c[0]?.length)).toBe(true));
    const items = ctx.setMenu.mock.calls.map((c) => c[0]).filter((a) => a?.length).pop();
    expect(items.map((a) => a.label)).toContain("Exportar fatura");
    items.find((a) => a.key === "settings").onRun();
    expect(await screen.findByText("Ajustes do cartão")).toBeTruthy();
  });
});

describe("Faturas no celular: chips, card e resumo de 6 temas", () => {
  it("chips de mês (a escolhida marcada), card com o valor e os 6 temas da massa", async () => {
    mount(routes());
    const total = await screen.findByTestId("invoice-total");
    expect(text(total)).toBe("R$ 1.638,25");
    const chips = screen.getAllByTestId("strip-tile");
    expect(chips.filter((c) => c.dataset.selected === "true")).toHaveLength(1);
    expect(screen.getByTestId("strip-chips").getAttribute("role")).toBe("tablist");
    const rows = await screen.findByTestId("invoice-summary");
    const names = ["Comparação", "Limite usado agora", "Ritmo do gasto", "O que mudou", "Categorias", "Parcelas e estornos"];
    const btns = within(rows).getAllByRole("button");
    expect(btns.map((b) => names.find((n) => b.textContent.startsWith(n)))).toEqual(names);
    expect(screen.queryByTestId("recent-block")).toBeNull();
    expect(screen.queryByText("Itens recentes")).toBeNull();
    await waitFor(() => expect(text(rows)).toContain("R$ 509,15"));
    for (const v of ["+40,7%", "91%", "+R$ 473,95", "R$ 764,07"]) expect(text(rows)).toContain(v);
  });

  it("cada tema abre a sua folha com os blocos de FC.14 e devolve o foco à linha", async () => {
    mount(routes());
    const rows = await screen.findByTestId("invoice-summary");
    const expectations = {
      "Comparação": ["Comparado a outubro", "Evolução das faturas"],
      "Limite usado agora": ["Limite usado agora"],
      "Ritmo do gasto": ["Saídas por semana"],
      "O que mudou": ["Mudou desde outubro", "Ver esses lançamentos no Extrato ›"],
      "Categorias": ["Gasto por categoria", "Orçamentos"],
      "Parcelas e estornos": ["Ver em Compromissos ›"],
    };
    for (const [name, wanted] of Object.entries(expectations)) {
      const row = within(rows).getAllByRole("button").find((b) => b.textContent.startsWith(name));
      row.focus();
      fireEvent.click(row);
      const dialog = await screen.findByRole("dialog");
      expect(text(dialog)).toContain("Fatura de novembro · R$ 1.638,25");
      for (const w of wanted) await waitFor(() => expect(text(dialog)).toContain(w));
      expect(within(dialog).queryByText("Itens recentes")).toBeNull();
      fireEvent.click(within(dialog).getByRole("button", { name: /Fechar/ }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(document.activeElement).toBe(row);
    }
  });

  it("'Ver esses lançamentos no Extrato ›' fecha a folha e navega para o Extrato da fatura", async () => {
    const { navigate } = mount(routes());
    const rows = await screen.findByTestId("invoice-summary");
    fireEvent.click(within(rows).getAllByRole("button").find((b) => b.textContent.startsWith("O que mudou")));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Ver esses lançamentos no Extrato ›" }));
    expect(navigate).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("trocar de fatura fecha a folha aberta", async () => {
    const { rerender } = mount(routes());
    const rows = await screen.findByTestId("invoice-summary");
    fireEvent.click(within(rows).getAllByRole("button")[0]);
    await screen.findByRole("dialog");
    rerender({ month: 10 });
    await waitFor(() => expect(screen.getAllByTestId("strip-tile").find((c) => c.dataset.selected === "true")?.textContent).toMatch(/^out/));
    await screen.findByTestId("invoice-summary");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("alvos de toque >= 44 nas linhas e nos chips", async () => {
    mount(routes());
    const rows = await screen.findByTestId("invoice-summary");
    for (const b of within(rows).getAllByRole("button")) expect(b.style.minHeight).toMatch(/^(4[4-9]|[5-9]\d)px$/);
    for (const c of screen.getAllByTestId("strip-tile")) expect(Number.parseInt(c.style.minHeight, 10)).toBeGreaterThanOrEqual(44);
  });

  it("dentro das folhas, toda linha tocável tem alvo >= 44", async () => {
    mount(routes());
    const rows = await screen.findByTestId("invoice-summary");
    for (const name of ["O que mudou", "Categorias", "Parcelas e estornos"]) {
      fireEvent.click(within(rows).getAllByRole("button").find((b) => b.textContent.startsWith(name)));
      const dialog = await screen.findByRole("dialog");
      await waitFor(() => expect(within(dialog).getAllByRole("button").length).toBeGreaterThan(1));
      const small = within(dialog).getAllByRole("button").filter((b) => !/Fechar/.test(b.getAttribute("aria-label") ?? b.textContent) && Number.parseInt(b.style.minHeight || "0", 10) < 44).map((b) => b.textContent.slice(0, 30));
      expect(small, name).toEqual([]);
      fireEvent.click(within(dialog).getByRole("button", { name: /Fechar/ }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  });

  it("'O que mudou': o número da linha é o nº de linhas da folha (nunca 0 com itens na folha)", async () => {
    mount(routesFor());
    const rows = await screen.findByTestId("invoice-summary");
    const row = within(rows).getAllByRole("button").find((b) => b.textContent.startsWith("O que mudou"));
    const shown = Number(text(row).match(/(\d+)\s*›?$/)?.[1]);
    fireEvent.click(row);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getAllByTestId("change-row").length).toBeGreaterThan(0));
    expect(shown).toBe(within(dialog).getAllByTestId("change-row").length);
    expect(shown).toBeGreaterThan(0);
  });

  it("resposta atrasada ao trocar de fatura: a folha aberta fecha e nunca mostra dado da fatura anterior", async () => {
    const slow = hold();
    const { rerender } = mount(routesFor({ extra: [
      { method: "GET", match: /\/invoices\/2026\/10$/, reply: () => slow.reply() },
      { method: "GET", match: /\/invoices\/2026\/11$/, reply: () => ok(withChanges()) },
    ] }));
    const rows = await screen.findByTestId("invoice-summary");
    fireEvent.click(within(rows).getAllByRole("button").find((b) => b.textContent.startsWith("Comparação")));
    const dialog = await screen.findByRole("dialog");
    expect(text(dialog)).toContain("R$ 1.638,25");
    rerender({ month: 10 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByTestId("invoice-summary")).toBeNull();
    expect(screen.queryByTestId("invoice-total")).toBeNull();
    slow.release(ok(invoiceWire({ total_amount: money(777), month_over_month_change: 5 })));
    await waitFor(() => expect(text(screen.getByTestId("invoice-total"))).toBe("R$ 777,00"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(text(screen.getByTestId("invoice-summary"))).toContain("+5,0%");
    expect(text(screen.getByTestId("invoice-summary"))).not.toContain("+40,7%");
  });

  it("a resposta atrasada da fatura anterior não sobrescreve a nova", async () => {
    const slow = hold();
    const { rerender } = mount(routesFor({ extra: [
      { method: "GET", match: /\/invoices\/2026\/11$/, reply: () => slow.reply() },
      { method: "GET", match: /\/invoices\/2026\/10$/, reply: () => ok(invoiceWire({ total_amount: money(777) })) },
    ] }));
    await screen.findByTestId("invoice-panel-skeleton");
    rerender({ month: 10 });
    await waitFor(() => expect(text(screen.getByTestId("invoice-total"))).toBe("R$ 777,00"));
    slow.release(ok(withChanges()));
    await new Promise((r) => setTimeout(r, 30));
    expect(text(screen.getByTestId("invoice-total"))).toBe("R$ 777,00");
  });

  it("erro do detalhe não vira resumo vazio; sem lançamento só mostra Comparação e Limite", async () => {
    mount(routesFor({ extra: [{ method: "GET", match: /\/invoices\/2026\/11$/, reply: () => fail(500) }] }));
    expect(await screen.findByTestId("invoice-panel-error")).toBeTruthy();
    expect(screen.queryByTestId("invoice-summary")).toBeNull();
    cleanup(); http.uninstall(); clearRequestMemory();
    mount(routesFor({ extra: [{ method: "GET", match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire({ items_count: 0, category_breakdown: [] })) }] }));
    const rows = await screen.findByTestId("invoice-summary");
    expect(within(rows).getAllByRole("button")).toHaveLength(2);
  });
});
