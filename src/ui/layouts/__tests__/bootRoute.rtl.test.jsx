// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { consumeBootHandoff, readOnboardedHint, shouldShowBootShell, writeOnboardedHint } from "../bootRoute.js";
import { PageEnter } from "../../components/primitives.jsx";
import { DashboardBootShell } from "../DashboardBootShell.jsx";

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

afterEach(cleanup);

describe("quando a casca da Visão Geral vale", () => {
  it("/dashboard com token", () => {
    expect(shouldShowBootShell({ pathname: "/dashboard", hasToken: true, lastHome: null, onboarded: true })).toBe(true);
  });
  it("/ com token só quando da última vez ela levou à Visão Geral (consultor não vê a casca pessoal)", () => {
    expect(shouldShowBootShell({ pathname: "/", hasToken: true, lastHome: "dashboard", onboarded: true })).toBe(true);
    expect(shouldShowBootShell({ pathname: "/", hasToken: true, lastHome: "consultant", onboarded: true })).toBe(false);
    expect(shouldShowBootShell({ pathname: "/", hasToken: true, lastHome: null, onboarded: true })).toBe(false);
  });
  it("quem ainda vai ao onboarding (ou nunca concluiu neste navegador) não vê a Visão Geral piscar", () => {
    expect(shouldShowBootShell({ pathname: "/dashboard", hasToken: true, lastHome: "dashboard", onboarded: false })).toBe(false);
    expect(shouldShowBootShell({ pathname: "/", hasToken: true, lastHome: "dashboard" })).toBe(false);
  });
  it("a dica de onboarding concluído é gravada e apagada", () => {
    writeOnboardedHint(true);
    expect(readOnboardedHint()).toBe(true);
    writeOnboardedHint(false);
    expect(readOnboardedHint()).toBe(false);
  });
  it("sem token ou em outra rota, nunca", () => {
    expect(shouldShowBootShell({ pathname: "/dashboard", hasToken: false, lastHome: "dashboard" })).toBe(false);
    expect(shouldShowBootShell({ pathname: "/transactions", hasToken: true, lastHome: "dashboard" })).toBe(false);
  });
});

describe("troca da casca para o app sem piscar", () => {
  it("depois da casca, o PageEnter do app não roda o fade de novo (uma vez só)", () => {
    render(<DashboardBootShell isMobile={false} />);
    expect(consumeBootHandoff()).toBe(true);
    expect(consumeBootHandoff()).toBe(false);
    const { container } = render(<PageEnter instant>x</PageEnter>);
    expect(container.firstChild.style.animation).toBe("none");
    const normal = render(<PageEnter>y</PageEnter>);
    expect(normal.container.firstChild.style.animation).toContain("fadeIn");
  });
});
