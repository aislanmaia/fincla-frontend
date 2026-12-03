// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useUndoNotice } from "../useUndoNotice.js";
import { useRecurringChargeActions } from "../useRecurringChargeActions.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card({ id: 1 });
const setup = (routes, reload = []) => {
  http = installHttp(routes);
  return renderHook(() => { const notices = useUndoNotice(); const a = useRecurringChargeActions({ organizationId: "o1", card: principal, notices, reload }); return { notices, a }; });
};
const item = { key: "netflix|stream", name: "Netflix" };
const PATCHOK = { method: "PATCH", match: /recurring-charges\/.+/, reply: () => ok({ key: "netflix|stream" }) };

describe("useRecurringChargeActions (BE-1/2)", () => {
  it("'Não é assinatura': PATCH dismissed:true, aviso e Desfazer manda dismissed:false (chave codificada)", async () => {
    const reload = vi.fn();
    const { result } = setup([PATCHOK], [reload]);
    await act(async () => { await result.current.a.dismiss(item); });
    expect(http.calls[0].path).toBe("/credit-cards/1/recurring-charges/netflix%7Cstream");
    expect(http.calls[0].data).toEqual({ dismissed: true });
    expect(result.current.notices.notice.text).toBe("Netflix saiu das assinaturas");
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls[1].data).toEqual({ dismissed: false });
    expect(reload).toHaveBeenCalledTimes(2);
    expect(result.current.notices.notice).toBeNull();
  });
  it("PATCH, POST e DELETE do ack levam organization_id", async () => {
    const { result } = setup([PATCHOK, { match: /alerts\/.+\/ack$/, reply: () => ok({ id: "a1" }) }]);
    await act(async () => { await result.current.a.dismiss(item); });
    await act(async () => { await result.current.a.ack({ id: "a1" }); });
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls.map((c) => c.method)).toEqual(["PATCH", "POST", "DELETE"]);
    expect(http.calls.map((c) => c.params.organization_id)).toEqual(["o1", "o1", "o1"]);
  });
  it("'Uso pouco' grava na hora sem aviso; 'Continuo usando' manda false", async () => {
    const reload = vi.fn();
    const { result } = setup([PATCHOK], [reload]);
    await act(async () => { await result.current.a.setLowUsage(item, true); });
    await act(async () => { await result.current.a.continueUsing(item); });
    expect(http.calls.map((c) => c.data)).toEqual([{ is_low_usage: true }, { is_low_usage: false }]);
    expect(result.current.notices.notice).toBeNull();
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("'Entendi': POST ack, aviso 'Aviso dispensado' e Desfazer = DELETE ack", async () => {
    const reload = vi.fn();
    const { result } = setup([{ match: /alerts\/.+\/ack$/, reply: () => ok({ id: "a/1" }) }], [reload]);
    await act(async () => { await result.current.a.ack({ id: "a/1" }); });
    expect(http.calls[0]).toMatchObject({ method: "POST", path: "/credit-cards/1/recurring-charges/alerts/a%2F1/ack" });
    expect(result.current.notices.notice.text).toBe("Aviso dispensado");
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls[1]).toMatchObject({ method: "DELETE", path: "/credit-cards/1/recurring-charges/alerts/a%2F1/ack" });
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it.each(["dismiss", "setLowUsage", "ack"])("falha em %s: aviso 'Não foi possível salvar' sem Desfazer e nada recarrega", async (name) => {
    const reload = vi.fn();
    const { result } = setup([{ match: /recurring-charges/, reply: () => fail(500) }], [reload]);
    await act(async () => { await (name === "ack" ? result.current.a.ack({ id: "x" }) : name === "dismiss" ? result.current.a.dismiss(item) : result.current.a.setLowUsage(item, true)); });
    expect(result.current.notices.notice).toMatchObject({ text: "Não foi possível salvar", undo: null });
    expect(reload).not.toHaveBeenCalled();
  });
  it("Desfazer que falha vira 'Não foi possível salvar'", async () => {
    let n = 0;
    const { result } = setup([{ match: /recurring-charges/, reply: () => (n++ === 0 ? ok({}) : fail(500)) }]);
    await act(async () => { await result.current.a.dismiss(item); });
    await act(async () => { await result.current.notices.undo(); });
    expect(result.current.notices.notice).toMatchObject({ text: "Não foi possível salvar", undo: null });
  });

  it.each(["dismiss", "setLowUsage", "ack"])("o aviso anterior sai na próxima ação (%s), antes da resposta", async (name) => {
    const gate = hold();
    const { result } = setup([{ match: /recurring-charges/, reply: () => gate.reply() }]);
    act(() => result.current.notices.notify({ id: "velho", text: "Aviso dispensado", undo: { run: async () => {} } }));
    expect(result.current.notices.notice).not.toBeNull();
    let p;
    act(() => { p = name === "ack" ? result.current.a.ack({ id: "x" }) : name === "dismiss" ? result.current.a.dismiss(item) : result.current.a.setLowUsage(item, true); });
    expect(result.current.notices.notice).toBeNull();
    await act(async () => { gate.release(ok({})); await p; });
  });
});
