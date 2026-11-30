/** @vitest-environment jsdom */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { RecentTransactionsSection } from "../RecentTransactionsSection.jsx";
import { WhereItWentSection } from "../WhereItWentSection.jsx";

/** 150 ms / 300 ms NA TELA de cada seção de lista, com relógio falso (sem rede). */
const vm = (status) => ({
  isMobile: false, organizationId: "o-gate2", shapeOrgId: "o-gate2", dimStyle: {}, retry: {}, onNav: () => {}, onNewTx: () => {},
  sections: { recent: status, where: status }, recentTransactions: [], categoryData: [], fmtRowSgn: (n) => String(n), fmtRowAbs: (n) => String(n),
  appliedRange: { start: "2026-04-01", end: "2026-04-30" }, labelRange: { start: "2026-04-01", end: "2026-04-30" },
  apiDataEnabled: false, transactionsRefreshToken: 0,
});
const count = (c, phase) => c.querySelectorAll(`.fincla-skel[data-phase='${phase}']`).length;

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe.each([["Últimas transações", RecentTransactionsSection], ["Para onde foi", WhereItWentSection]])("%s — 150 ms e 300 ms", (_n, Section) => {
  it("blank antes de 150 ms; cinza aos 160 ms; dado aos 200 ms não tira o cinza antes de 450 ms", () => {
    const { container, rerender } = render(<Section vm={vm("loading")} />);
    expect(count(container, "skeleton")).toBe(0);
    expect(count(container, "blank")).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(160); });
    expect(count(container, "skeleton")).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(40); });
    rerender(<Section vm={vm("ready")} />);
    expect(count(container, "skeleton")).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(200); }); // 400 ms
    expect(count(container, "skeleton")).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(100); }); // 500 ms
    expect(count(container, "skeleton")).toBe(0);
  });
  it("carga rápida (80 ms): nunca aparece cinza", () => {
    const { container, rerender } = render(<Section vm={vm("loading")} />);
    act(() => { vi.advanceTimersByTime(80); });
    rerender(<Section vm={vm("ready")} />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(count(container, "skeleton")).toBe(0);
  });
});
