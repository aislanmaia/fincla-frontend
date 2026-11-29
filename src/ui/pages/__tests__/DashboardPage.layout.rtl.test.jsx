/** @vitest-environment jsdom */

import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { DashboardPage } from "../DashboardPage.jsx";
import { FAKE_TODAY, apiCategory, dashboardApi } from "../../../test/fakeDashboardApi.js";

/**
 * Grade da Visão Geral por largura da ÁREA DE CONTEÚDO (medida no elemento), com a API dublada por MSW.
 * Prende ORDEM, colunas e a mesma lista de blocos em toda largura.
 */
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  CartesianGrid: () => null,
  ComposedChart: ({ children }) => <div>{children}</div>,
  Line: () => null,
  ReferenceLine: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

const server = setupServer();
let contentWidth = 1200;
const observers = [];
const realClientWidth = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get() {
      return this.dataset?.testid === "dashboard-page" ? contentWidth : 0;
    },
  });
  globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    disconnect() {}
  };
});
afterAll(() => {
  server.close();
  Object.defineProperty(Element.prototype, "clientWidth", realClientWidth);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FAKE_TODAY);
  localStorage.clear();
  observers.length = 0;
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.useRealTimers();
});

const props = {
  onNav: vi.fn(),
  stateCtrl: { mounted: true, isMobile: false },
  dataMode: "live",
  organizationId: "org-rtl",
  onNewTx: vi.fn(),
};

function serve() {
  const api = dashboardApi({ categories: [apiCategory({ id: "c1", name: "Alimentação", total: 100, color: "#10B981" })] });
  server.resetHandlers(
    http.get("*/v1/budgets", () => HttpResponse.json({ budgets: [], summary: {} })),
    ...api.handlers,
  );
}

async function renderAt(width, extra = {}) {
  contentWidth = width;
  serve();
  render(<DashboardPage {...props} {...extra} />);
  await screen.findByTestId("where-it-went");
  return screen.getByTestId("dashboard-page");
}
const cellKeys = () => [...document.querySelectorAll("[data-dash-cell]")].map((e) => e.getAttribute("data-dash-cell"));

describe("grade da Visão Geral", () => {
  it.each([
    [390, "one"], [680, "one"], [959, "one"], [960, "two"], [1164, "two"], [1535, "two"], [1536, "wide"], [1700, "wide"], [2300, "wide"],
  ])("área de %ipx => faixa %s", async (w, band) => {
    const root = await renderAt(w);
    expect(root.getAttribute("data-layout")).toBe(band);
  });

  it("a lista de blocos é a mesma em toda largura", async () => {
    const lists = [];
    for (const w of [390, 1164, 1700]) {
      const { unmount } = render(<span />);
      unmount();
      await renderAt(w);
      lists.push(cellKeys().sort());
      cleanup();
    }
    expect(lists[0]).toEqual(["invoices", "recent", "rhythm", "upcoming", "where"]);
    expect(lists[1]).toEqual(lists[0]);
    expect(lists[2]).toEqual(lists[0]);
  });

  it("duas colunas: principal (ritmo, transações) e lateral (para onde foi, faturas, próximos), nessa ordem", async () => {
    const root = await renderAt(1164);
    const main = root.querySelector("[data-dash-col=main]");
    const side = root.querySelector("[data-dash-col=side]");
    const keys = (c) => [...c.querySelectorAll("[data-dash-cell]")].map((e) => e.getAttribute("data-dash-cell"));
    expect(keys(main)).toEqual(["rhythm", "recent"]);
    expect(keys(side)).toEqual(["where", "invoices", "upcoming"]);
    expect(root.querySelector("[data-dash-grid]").style.gridTemplateColumns).toBe("minmax(0, 2fr) minmax(320px, 1fr)");
  });

  it("telas largas: ritmo 8 + para onde foi 4 em cima; transações 5 + faturas 4 + próximos 3 embaixo", async () => {
    await renderAt(1700);
    const at = (k) => {
      const s = document.querySelector(`[data-dash-cell=${k}]`).style;
      return [s.gridColumn, s.gridRow];
    };
    expect(at("rhythm")).toEqual(["1 / 9", "1"]);
    expect(at("where")).toEqual(["9 / 13", "1"]);
    expect(at("recent")).toEqual(["1 / 6", "2"]);
    expect(at("invoices")).toEqual(["6 / 10", "2"]);
    expect(at("upcoming")).toEqual(["10 / 13", "2"]);
  });

  it("a faixa muda quando a área de conteúdo muda, sem mudar a janela", async () => {
    const root = await renderAt(1500);
    expect(root.getAttribute("data-layout")).toBe("two");
    contentWidth = 1560;
    await act(async () => observers.forEach((o) => o.cb([])));
    expect(root.getAttribute("data-layout")).toBe("wide");
    contentWidth = 900;
    await act(async () => observers.forEach((o) => o.cb([])));
    expect(root.getAttribute("data-layout")).toBe("one");
  });

  it("reserva os lugares das faturas e dos próximos 14 dias para os slots", async () => {
    await renderAt(1164, {
      slots: { invoices: <div data-testid="slot-inv">FAT</div>, upcoming: <div data-testid="slot-up">PROX</div> },
    });
    expect(document.querySelector("[data-dash-cell=invoices]")).toContainElement(screen.getByTestId("slot-inv"));
    expect(document.querySelector("[data-dash-cell=upcoming]")).toContainElement(screen.getByTestId("slot-up"));
    expect(screen.queryByText("Próximos Débitos")).toBeNull();
  });

  it("sem a classe de largura: o app ocupa a largura toda, sem max-width", async () => {
    const root = await renderAt(2300);
    expect(root.style.maxWidth).toBe("");
    expect(root.style.margin).toBe("");
  });

  it("títulos das seções: 16px, peso 600, 'Ritmo de gastos' sem G maiúsculo (F-29)", async () => {
    await renderAt(1164);
    for (const t of ["Ritmo de gastos", "Para onde foi", "Últimas transações", "Próximos Débitos"]) {
      const el = screen.getByText(t);
      expect([t, el.style.fontSize, el.style.fontWeight]).toEqual([t, "16px", "600"]);
    }
    expect(screen.queryByText("Ritmo de Gastos")).toBeNull();
  });

  it("cabeçalho de 'Para onde foi' não quebra palavra: título, total e 'de R$ limite' ficam inteiros (F-32)", async () => {
    await renderAt(1164);
    expect(screen.getByText("Para onde foi").style.whiteSpace).toBe("nowrap");
    expect(screen.getByTestId("where-total").style.whiteSpace).toBe("nowrap");
    expect(screen.getByTestId("where-header").style.flexWrap).toBe("wrap");
    const row = (await screen.findAllByTestId("where-row"))[0];
    expect(row.querySelector("b").parentElement.style.whiteSpace).toBe("nowrap");
  });

  it("slot nulo: o bloco não existe na grade (sem célula, sem vão) e a linha de baixo ocupa as 12 colunas", async () => {
    await renderAt(1700, { slots: { invoices: null, upcoming: null } });
    expect(cellKeys().sort()).toEqual(["recent", "rhythm", "where"]);
    expect(screen.queryByText("Próximos Débitos")).toBeNull();
    expect(document.querySelector("[data-dash-cell=recent]").style.gridColumn).toBe("1 / 13");
    cleanup();
    await renderAt(1700, { slots: { invoices: null } });
    const at = (k) => document.querySelector(`[data-dash-cell=${k}]`).style.gridColumn;
    expect([at("recent"), at("upcoming")]).toEqual(["1 / 8", "8 / 13"]);
    cleanup();
    await renderAt(1700, { slots: { upcoming: null } });
    expect([at("recent"), at("invoices")]).toEqual(["1 / 8", "8 / 13"]);
  });

  it("slot nulo em duas colunas: a lateral só empilha o que existe, sem célula vazia", async () => {
    const root = await renderAt(1164, { slots: { invoices: null, upcoming: null } });
    const side = root.querySelector("[data-dash-col=side]");
    expect([...side.querySelectorAll("[data-dash-cell]")].map((e) => e.dataset.dashCell)).toEqual(["where"]);
  });
});
