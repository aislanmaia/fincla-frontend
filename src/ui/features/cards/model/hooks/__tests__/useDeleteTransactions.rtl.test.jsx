// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, hold } from "./httpDouble.js";
import { useDeleteTransactions, DELETE_FAILED } from "../useDeleteTransactions.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());

const trash = (id, ids) => ({ trash_id: id, transaction_ids: ids });
const setup = (routes, reload = []) => {
  http = installHttp(routes);
  return renderHook(() => useDeleteTransactions({ organizationId: "o1", notices: { leave: vi.fn() }, reload }));
};
const del = (reply) => ({ method: "DELETE", match: /^\/transactions\/\d+$/, reply });
const restoreRoute = (reply) => ({ method: "POST", match: /^\/transactions\/trash\/[^/]+\/restore$/, reply });

describe("useDeleteTransactions (BE-13)", () => {
  it("exclui e devolve {trashIds}; recarrega só os blocos pedidos, uma vez", async () => {
    const reload = vi.fn();
    const { result } = setup([del((c) => ok(trash(`t${c.path.split("/").pop()}`, [Number(c.path.split("/").pop())])))], [reload]);
    let out;
    await act(async () => { out = await result.current.deleteTransactions({ ids: [11] }); });
    expect(out).toEqual({ trashIds: ["t11"] });
    expect(http.calls[0]).toMatchObject({ method: "DELETE", path: "/transactions/11", params: { organization_id: "o1" } });
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("parcela leva a compra inteira: ids da mesma compra fazem UM pedido só", async () => {
    const { result } = setup([del((c) => ok(c.path.endsWith("/21") ? trash("compra", [21, 22, 23]) : trash("avulso", [30])))]);
    let out;
    await act(async () => { out = await result.current.deleteTransactions({ ids: [21, 22, 23, 30] }); });
    expect(http.calls.map((c) => c.path)).toEqual(["/transactions/21", "/transactions/30"]);
    expect(out).toEqual({ trashIds: ["compra", "avulso"] });
  });
  it("422 com o passo vira a mensagem do servidor; nada recarrega", async () => {
    const reload = vi.fn();
    const message = "Este lançamento é o aporte de uma meta. Desfaça o aporte na meta antes de excluí-lo.";
    const { result } = setup([del(() => ({ status: 422, data: { detail: { message } } }))], [reload]);
    let caught;
    await act(async () => { caught = await result.current.deleteTransactions({ ids: [11] }).catch((e) => e); });
    expect(caught).toBeInstanceOf(Error);
    expect(result.current.error).toBe(message);
    expect(reload).not.toHaveBeenCalled();
  });
  it("erro sem mensagem do servidor: texto genérico da §6", async () => {
    const { result } = setup([del(() => ({ status: 500, data: { detail: "boom" } }))]);
    await act(async () => { await result.current.deleteTransactions({ ids: [11] }).catch(() => {}); });
    expect(result.current.error).toBe(DELETE_FAILED);
    expect(DELETE_FAILED).toBe("Não foi possível excluir o lançamento.");
  });
  it("falha no meio do lote: o erro carrega os trashIds que já foram e a tela recarrega (mudou)", async () => {
    const reload = vi.fn();
    const { result } = setup([del((c) => (c.path.endsWith("/12") ? { status: 500, data: {} } : ok(trash("t11", [11]))))], [reload]);
    let caught;
    await act(async () => { caught = await result.current.deleteTransactions({ ids: [11, 12, 13] }).catch((e) => e); });
    expect(caught.trashIds).toEqual(["t11"]);
    expect(http.count(/\/13$/)).toBe(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("restore desfaz na ordem inversa, com o id de cada lixeira, e recarrega", async () => {
    const reload = vi.fn();
    const { result } = setup([restoreRoute((c) => ok(trash(c.path.split("/")[3], [1])))], [reload]);
    await act(async () => { await result.current.restore({ trashIds: ["a", "b", "c"] }); });
    expect(http.calls.map((c) => c.path)).toEqual(["/transactions/trash/c/restore", "/transactions/trash/b/restore", "/transactions/trash/a/restore"]);
    expect(http.calls[0].params.organization_id).toBe("o1");
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("restore recusado (422 com o passo): mensagem do servidor, para ali e o erro sobe para o aviso", async () => {
    const message = "Não foi possível restaurar: a conta deste lançamento não existe mais ou foi encerrada.";
    const { result } = setup([restoreRoute((c) => (c.path.includes("/b/") ? { status: 422, data: { detail: { code: "business_rule", message } } } : ok(trash("x", [1]))))]);
    let caught;
    await act(async () => { caught = await result.current.restore({ trashIds: ["a", "b", "c"] }).catch((e) => e); });
    expect(caught).toBeInstanceOf(Error);
    expect(result.current.error).toBe(message);
    expect(http.calls.map((c) => c.path.split("/")[3])).toEqual(["c", "b"]);
  });
  it("2º clique com o pedido em voo não faz outro DELETE", async () => {
    const gate = hold();
    const { result } = setup([del(() => gate.reply())]);
    let p1;
    act(() => { p1 = result.current.deleteTransactions({ ids: [11] }); });
    await act(async () => { await result.current.deleteTransactions({ ids: [11] }).catch(() => {}); });
    await act(async () => { gate.release(ok(trash("t", [11]))); await p1; });
    expect(http.count(/^\/transactions\/11$/)).toBe(1);
  });
  it("sem ids não faz pedido", async () => {
    const { result } = setup([]);
    let out;
    await act(async () => { out = await result.current.deleteTransactions({ ids: [] }); });
    expect(out).toEqual({ trashIds: [] });
    expect(http.calls).toHaveLength(0);
  });
});
