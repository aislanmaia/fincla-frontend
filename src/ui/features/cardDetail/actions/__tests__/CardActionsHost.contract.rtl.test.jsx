/** @vitest-environment jsdom */
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CardActionsHost } from "../CardActionsHost.jsx";
import { useCardActions } from "../useCardActions.js";

afterEach(cleanup);
const card = { id: 7, currency: "BRL", account_id: "acc-1" };
const transaction = { id: 11 };
const invoice = { year: 2026, month: 11 };

function mount(hostProps = {}) {
  const wrapper = ({ children }) => <CardActionsHost organizationId="org-1" today="2026-11-27" canReconcile {...hostProps}>{children}</CardActionsHost>;
  return renderHook(() => useCardActions(), { wrapper });
}

describe("CardActionsHost / useCardActions: contrato (FE-T01)", () => {
  it("expõe as funções do contrato e começa sem nada aberto", () => {
    const { result } = mount();
    expect(result.current.active).toBeNull();
    for (const name of ["openPurchase", "openMarkPaid", "openMoveInstallment", "openDeletePurchase", "openRefund", "openReconcile", "close"]) expect(typeof result.current[name]).toBe("function");
  });

  it.each([
    ["openPurchase", { card, transaction }, "purchase"],
    ["openMarkPaid", { card, invoice }, "mark-paid"],
    ["openMoveInstallment", { card, rows: [transaction] }, "move"],
    ["openDeletePurchase", { card, transaction }, "delete"],
    ["openReconcile", { card, invoice }, "reconcile"],
  ])("%s abre a superfície '%s' e close() fecha", (fn, args, kind) => {
    const { result } = mount();
    act(() => result.current[fn](args));
    expect(result.current.active).toEqual({ kind, args });
    act(() => result.current.close());
    expect(result.current.active).toBeNull();
  });

  it("argumento faltando é ignorado (não abre, não lança)", () => {
    const { result } = mount();
    act(() => result.current.openPurchase({ card }));
    act(() => result.current.openMoveInstallment({ card, rows: [] }));
    expect(result.current.active).toBeNull();
  });

  it("sem papel de conferir, openReconcile não abre", () => {
    const { result } = mount({ canReconcile: false });
    act(() => result.current.openReconcile({ card, invoice }));
    expect(result.current.active).toBeNull();
  });

  it("openRefund delega ao onNewRefund da tela e não abre superfície do host", () => {
    const onNewRefund = vi.fn();
    const { result } = mount({ onNewRefund });
    act(() => result.current.openRefund({ card, transaction }));
    expect(onNewRefund).toHaveBeenCalledWith({ card, transaction });
    expect(result.current.active).toBeNull();
  });

  it("abrir outra superfície troca a anterior (uma por vez)", () => {
    const { result } = mount();
    act(() => result.current.openPurchase({ card, transaction }));
    act(() => result.current.openMarkPaid({ card, invoice }));
    expect(result.current.active.kind).toBe("mark-paid");
  });

  it("usar o hook fora do host falha na montagem", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useCardActions())).toThrow(/CardActionsHost/);
    spy.mockRestore();
  });
});
