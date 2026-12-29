// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useUndoNotice, useAction, afterWrite } from "../useUndoNotice.js";
import { useKeyedResource, requestKey } from "../requestKey.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { http?.uninstall(); vi.useRealTimers(); });

describe("useUndoNotice (o cronômetro é de quem desenha o aviso; o hook só expira pelo id)", () => {
  it("o aviso sai na próxima ação, e `expire` só tira o aviso com o mesmo id", async () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "Aviso dispensado", undo: { run: async () => {} } }));
    act(() => result.current.expire("outro"));
    expect(result.current.notice?.text).toBe("Aviso dispensado");
    act(() => result.current.expire("a"));
    expect(result.current.notice).toBeNull();
    act(() => result.current.notify({ id: "b", text: "y", undo: null }));
    act(() => result.current.leave("flow-opened"));
    expect(result.current.notice).toBeNull();
  });
  it("troca de rota e nova mutação também tiram o aviso", () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "x", undo: null }));
    act(() => result.current.leave("route-changed"));
    expect(result.current.notice).toBeNull();
    act(() => result.current.notify({ id: "b", text: "y", undo: null }));
    act(() => result.current.leave("mutation-started"));
    expect(result.current.notice).toBeNull();
  });
  it("Desfazer fecha o aviso e executa a operação inversa uma vez", async () => {
    const run = vi.fn(async () => "feito");
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "x", undo: { run } }));
    let out;
    await act(async () => { out = await result.current.undo(); });
    expect(run).toHaveBeenCalledTimes(1);
    expect(out).toBe("feito");
    expect(result.current.notice).toBeNull();
  });
  it("se o desfazer falha, o aviso vira 'Não foi possível salvar' sem Desfazer", async () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "x", undo: { run: async () => { throw new Error("x"); } } }));
    await act(async () => { await result.current.undo(); });
    expect(result.current.notice).toMatchObject({ text: "Não foi possível salvar", undo: null });
  });
  it("sem aviso, undo não faz nada", async () => {
    const { result } = renderHook(() => useUndoNotice());
    await act(async () => { expect(await result.current.undo()).toBeNull(); });
  });
});

describe("useAction", () => {
  it("segundo clique enquanto espera não dispara outra tarefa", async () => {
    const gate = hold();
    const task = vi.fn(() => gate.reply());
    const { result } = renderHook(() => useAction());
    let first;
    act(() => { first = result.current.run(task, () => "erro"); });
    expect(result.current.pending).toBe(true);
    let second;
    await act(async () => { second = await result.current.run(task, () => "erro"); });
    expect(second).toMatchObject({ ok: false, skipped: true });
    await act(async () => { gate.release("v"); await first; });
    expect(task).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });
  it("erro guarda a mensagem e limpa no próximo pedido", async () => {
    const { result } = renderHook(() => useAction());
    await act(async () => { await result.current.run(async () => { throw new Error("x"); }, () => "Falhou."); });
    expect(result.current.error).toBe("Falhou.");
    await act(async () => { await result.current.run(async () => 1, () => "Falhou."); });
    expect(result.current.error).toBeNull();
  });
});

describe("afterWrite", () => {
  it("esquece a memória da organização e chama só os reloads dados", async () => {
    http = installHttp([{ match: /\/ping$/, reply: () => ok({ n: 1 }) }]);
    const load = () => import("../../../../../../api/client").then((m) => m.default.get("/ping").then((r) => r.data));
    const a = renderHook(() => useKeyedResource({ key: requestKey("x", "o1", "k"), load }));
    await waitFor(() => expect(a.result.current.status).toBe("ready"));
    a.unmount();
    afterWrite("o1", []);
    const b = renderHook(() => useKeyedResource({ key: requestKey("x", "o1", "k"), load }));
    expect(b.result.current.status).toBe("loading");
    const r1 = vi.fn(); const r2 = vi.fn();
    afterWrite("o1", [r1]);
    expect(r1).toHaveBeenCalledTimes(1);
    expect(r2).not.toHaveBeenCalled();
  });

  it("sem cronômetro: horas depois e com todos os timers rodados o aviso segue, e nenhum timer foi armado", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "x", undo: { run: async () => {} } }));
    expect(vi.getTimerCount()).toBe(0);
    act(() => { vi.advanceTimersByTime(24 * 60 * 60 * 1000); vi.runAllTimers(); });
    expect(result.current.notice?.text).toBe("x");
  });
  it("dois undo() no mesmo tique executam a inversa UMA vez", async () => {
    const run = vi.fn(async () => "feito");
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.notify({ id: "a", text: "x", undo: { run } }));
    await act(async () => { await Promise.all([result.current.undo(), result.current.undo()]); });
    expect(run).toHaveBeenCalledTimes(1);
  });
});
