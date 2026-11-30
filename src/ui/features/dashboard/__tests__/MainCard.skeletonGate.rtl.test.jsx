/** @vitest-environment jsdom */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { MainCard } from "../MainCard.jsx";

/**
 * O card principal respeita 150 ms (nada cinza antes) e 300 ms (o cinza que apareceu fica ao menos isso),
 * provado NA TELA com relógio falso (sem rede): a troca de "carregando" para "pronto" não pode tirar o esqueleto cedo.
 */
const fmt = (n) => `R$ ${Math.abs(n).toFixed(2)}`;
const vmWith = (status) => ({
  isMobile: false, tone: "neutral", verdict: "neutral", statement: null, reserve: null, onNav: () => {},
  apiFailedNoSummary: false, organizationId: "o-gate", shapeOrgId: "o-gate", dimStyle: {}, retry: {},
  sections: { stats: status, balance: status, overview: status, alerts: status },
  signals: { alertsResponse: null }, invoices: { status: "ready", entries: [] },
  accountBalances: { list: null, count: 0, rows: [] },
  fmtAbs: fmt, fmtSgn: fmt, inc: 0, exp: 0, balance: 0, totalsKnown: false, periodHasToday: true,
  periodInOneMonth: true, statementMonth: "abril", kpiPeriodPhrase: "Abril", isPeriodWithoutActivity: false,
  monthlyIncome: null, pace: null, paceTone: null, baseCode: "BRL",
});
// Só o que o PRÓPRIO card controla (Saldo total e Entrou/Saiu): os avisos têm o gate deles.
const SEL = "[data-testid='dashboard-headline-saldo-conta'] .fincla-skel";
const visible = (c) => c.querySelectorAll(`${SEL}[data-phase='skeleton']`).length;
const blank = (c) => c.querySelectorAll(`${SEL}[data-phase='blank']`).length;

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("<MainCard> — 150 ms e 300 ms na tela", () => {
  it("antes de 150 ms só 'blank'; aos 160 ms o cinza aparece; o dado chega aos 200 ms mas o cinza fica até 450 ms", () => {
    const { container, rerender } = render(<MainCard vm={vmWith("loading")} />);
    expect(visible(container)).toBe(0);
    expect(blank(container)).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(100); });
    expect(visible(container)).toBe(0);
    act(() => { vi.advanceTimersByTime(60); }); // 160 ms
    expect(visible(container)).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(40); }); // 200 ms: o dado chega
    rerender(<MainCard vm={vmWith("ready")} />);
    expect(visible(container)).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(200); }); // 400 ms: ainda dentro dos 300 ms de mínimo visível (desde 150)
    expect(visible(container)).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(100); }); // 500 ms
    expect(visible(container)).toBe(0);
  });

  it("carga rápida (dado aos 80 ms): nunca aparece cinza", () => {
    const { container, rerender } = render(<MainCard vm={vmWith("loading")} />);
    act(() => { vi.advanceTimersByTime(80); });
    rerender(<MainCard vm={vmWith("ready")} />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(visible(container)).toBe(0);
  });
});
