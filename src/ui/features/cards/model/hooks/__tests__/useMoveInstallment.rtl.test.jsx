// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useUndoNotice } from "../useUndoNotice.js";
import { useMoveInstallment } from "../useMoveInstallment.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card({ id: 1 });
const setup = (routes, reload = []) => {
  http = installHttp(routes);
  return renderHook(() => { const notices = useUndoNotice(); const m = useMoveInstallment({ organizationId: "o1", card: principal, notices, reload }); return { notices, m }; });
};
const base = { transactionId: 55, n: 3, purchase: "Notebook", origin: { year: 2026, month: 11 }, target: { year: 2026, month: 12 } };
const movedOk = { status: 200, data: { moved: 1 } };

describe("useMoveInstallment (BE-6)", () => {
  it("move com scope following, avisa e Desfazer volta para a origem com o MESMO scope", async () => {
    const reload = vi.fn();
    const { result } = setup([{ method: "PATCH", match: /move-invoice$/, reply: () => movedOk }], [reload]);
    await act(async () => { await result.current.m.move({ ...base, scope: "following", count: 4 }); });
    expect(http.calls[0].path).toBe("/credit-cards/1/installments/55/move-invoice");
    expect(http.calls[0].data).toEqual({ target_year: 2026, target_month: 12, scope: "following" });
    expect(result.current.notices.notice.text).toBe("4 parcelas movidas para dezembro");
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls[1].data).toEqual({ target_year: 2026, target_month: 11, scope: "following" });
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("uma parcela: texto 'Parcela 3 do Notebook movida para dezembro' e scope single por padrão", async () => {
    const { result } = setup([{ match: /move-invoice$/, reply: () => movedOk }]);
    await act(async () => { await result.current.m.move(base); });
    expect(result.current.notices.notice.text).toBe("Parcela 3 do Notebook movida para dezembro");
    expect(http.calls[0].data.scope).toBe("single");
  });
  it("destino igual à origem não faz pedido", async () => {
    const { result } = setup([{ match: /move-invoice$/, reply: () => movedOk }]);
    await act(async () => { await result.current.m.move({ ...base, target: base.origin }); });
    expect(http.calls).toHaveLength(0);
  });
  it("erro: 'Não foi possível mover a parcela.', sem aviso e sem recarregar", async () => {
    const reload = vi.fn();
    const { result } = setup([{ match: /move-invoice$/, reply: () => fail(500) }], [reload]);
    await act(async () => { await result.current.m.move(base); });
    expect(result.current.m.error).toBe("Não foi possível mover a parcela.");
    expect(result.current.notices.notice).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
  it("nova mutação tira o aviso anterior", async () => {
    const { result } = setup([{ match: /move-invoice$/, reply: () => movedOk }]);
    await act(async () => { await result.current.m.move(base); });
    const gate = hold();
    http.uninstall();
    http = installHttp([{ match: /move-invoice$/, reply: () => gate.reply() }]);
    let p;
    act(() => { p = result.current.m.move({ ...base, transactionId: 56 }); });
    expect(result.current.notices.notice).toBeNull();
    await act(async () => { gate.release(movedOk); await p; });
    expect(result.current.notices.notice.id).toContain("56");
  });
});
