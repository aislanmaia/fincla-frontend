// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory, forgetOrganization, requestKey, useKeyedResource } from "../requestKey.js";

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
beforeEach(() => clearRequestMemory());
afterEach(() => clearRequestMemory());

describe("requestKey", () => {
  it("é estável e diferencia organização, cartão e fatura", () => {
    expect(requestKey("invoice", "o1", 1, "2026-11")).toBe(requestKey("invoice", "o1", 1, "2026-11"));
    expect(requestKey("invoice", "o1", 1, "2026-11")).not.toBe(requestKey("invoice", "o2", 1, "2026-11"));
    expect(requestKey("invoice", "o1", 1, "2026-11")).not.toBe(requestKey("invoice", "o1", 2, "2026-11"));
    expect(requestKey("invoice", "o1", 1, "2026-11")).not.toBe(requestKey("invoice", "o1", 1, "2026-12"));
  });
});

describe("useKeyedResource", () => {
  it("1ª visita: loading sem dado, depois ready", async () => {
    const d = deferred();
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 1), load: () => d.promise }));
    expect(result.current).toMatchObject({ status: "loading", data: null });
    await act(async () => d.resolve("v1"));
    expect(result.current).toMatchObject({ status: "ready", data: "v1" });
  });

  it("resposta atrasada de outra chave nunca chega à tela (cartão A segurado, troca para B)", async () => {
    const a = deferred(); const b = deferred();
    const loads = { A: () => a.promise, B: () => b.promise };
    const { result, rerender } = renderHook(({ id }) => useKeyedResource({ key: requestKey("c", "o", id), load: loads[id] }), { initialProps: { id: "A" } });
    await act(async () => {}); // o pedido de A já saiu
    rerender({ id: "B" });
    expect(result.current).toMatchObject({ status: "loading", data: null });
    await act(async () => b.resolve("dado-B"));
    expect(result.current.data).toBe("dado-B");
    await act(async () => a.resolve("dado-A-velho"));
    expect(result.current).toMatchObject({ status: "ready", data: "dado-B", isRefreshing: false });
  });

  it("na troca de chave, nenhuma renderização mostra o dado da anterior", async () => {
    const seen = [];
    const { result, rerender } = renderHook(({ id }) => { const r = useKeyedResource({ key: requestKey("c", "o", id), load: async () => `dado-${id}` }); seen.push(r.data); return r; }, { initialProps: { id: "A" } });
    await waitFor(() => expect(result.current.data).toBe("dado-A"));
    seen.length = 0;
    rerender({ id: "B" });
    await waitFor(() => expect(result.current.data).toBe("dado-B"));
    expect(seen).not.toContain("dado-A");
  });

  it("erro é error (nunca vazio) e retry refaz só este pedido", async () => {
    let calls = 0;
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("e", "o"), load: async () => { calls += 1; if (calls === 1) throw { response: { status: 500 } }; return ["x"]; } }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.data).toBeNull();
    expect(result.current.error.status).toBe(500);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(calls).toBe(2);
  });

  it("403 vem marcado (sem 'Tentar de novo')", async () => {
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("e", "o"), load: async () => { throw { response: { status: 403 } }; } }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error.forbidden).toBe(true);
  });

  it("revisita: mostra o anterior sem loading e atualiza no lugar", async () => {
    let n = 0;
    const load = async () => `v${++n}`;
    const first = renderHook(() => useKeyedResource({ key: requestKey("r", "o"), load }));
    await waitFor(() => expect(first.result.current.data).toBe("v1"));
    first.unmount();
    const d = deferred();
    const second = renderHook(() => useKeyedResource({ key: requestKey("r", "o"), load: () => d.promise }));
    expect(second.result.current).toMatchObject({ status: "ready", data: "v1", isRefreshing: true });
    await act(async () => d.resolve("v2"));
    expect(second.result.current).toMatchObject({ status: "ready", data: "v2", isRefreshing: false });
  });

  it("falha da atualização numa revisita mantém o dado e vem refreshError (nunca esvazia)", async () => {
    const first = renderHook(() => useKeyedResource({ key: requestKey("r2", "o"), load: async () => "v1" }));
    await waitFor(() => expect(first.result.current.data).toBe("v1"));
    first.unmount();
    const second = renderHook(() => useKeyedResource({ key: requestKey("r2", "o"), load: async () => { throw { response: { status: 500 } }; } }));
    await waitFor(() => expect(second.result.current.refreshError).not.toBeNull());
    expect(second.result.current).toMatchObject({ status: "ready", data: "v1" });
  });

  it("reload (depois de salvar) troca o número no lugar, sem loading", async () => {
    let n = 0;
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("rl", "o"), load: async () => ++n }));
    await waitFor(() => expect(result.current.data).toBe(1));
    const statuses = [];
    act(() => result.current.reload());
    statuses.push(result.current.status);
    await waitFor(() => expect(result.current.data).toBe(2));
    expect(statuses).toEqual(["ready"]);
  });

  it("outra organização nunca lê a memória da primeira", async () => {
    const a = renderHook(() => useKeyedResource({ key: requestKey("m", "org-A", 1), load: async () => "segredo-A" }));
    await waitFor(() => expect(a.result.current.data).toBe("segredo-A"));
    const d = deferred();
    const b = renderHook(() => useKeyedResource({ key: requestKey("m", "org-B", 1), load: () => d.promise }));
    expect(b.result.current).toMatchObject({ status: "loading", data: null });
  });

  it("forgetOrganization esquece só aquela organização", async () => {
    const a = renderHook(() => useKeyedResource({ key: requestKey("m", "org-A", 1), load: async () => "A" }));
    const b = renderHook(() => useKeyedResource({ key: requestKey("m", "org-B", 1), load: async () => "B" }));
    await waitFor(() => expect(a.result.current.data && b.result.current.data).toBeTruthy());
    a.unmount(); b.unmount();
    forgetOrganization("org-A");
    const d = deferred();
    expect(renderHook(() => useKeyedResource({ key: requestKey("m", "org-A", 1), load: () => d.promise })).result.current.status).toBe("loading");
    expect(renderHook(() => useKeyedResource({ key: requestKey("m", "org-B", 1), load: () => d.promise })).result.current.status).toBe("ready");
  });

  it("sem chave (sem organização): idle, nenhum pedido", () => {
    let calls = 0;
    const { result } = renderHook(() => useKeyedResource({ key: null, load: async () => { calls += 1; } }));
    expect(result.current.status).toBe("idle");
    expect(calls).toBe(0);
  });

describe("useKeyedResource: falha atrasada", () => {
  it("a FALHA da chave antiga nunca entra no estado da nova (nem como erro, nem como refreshError)", async () => {
    const a = deferred(); const b = deferred();
    const loads = { A: () => a.promise, B: () => b.promise };
    const { result, rerender } = renderHook(({ id }) => useKeyedResource({ key: requestKey("c", "o", id), load: loads[id] }), { initialProps: { id: "A" } });
    await act(async () => {}); // o pedido de A já saiu (senão a troca de chave o cancela antes de sair)
    rerender({ id: "B" });
    await act(async () => b.resolve("dado-B"));
    await act(async () => a.reject(new Error("velha")));
    expect(result.current).toMatchObject({ status: "ready", data: "dado-B", isRefreshing: false, error: null, refreshError: null });
  });
  it("a FALHA da chave antiga com a nova ainda carregando não vira erro da nova", async () => {
    const a = deferred(); const b = deferred();
    const loads = { A: () => a.promise, B: () => b.promise };
    const { result, rerender } = renderHook(({ id }) => useKeyedResource({ key: requestKey("c", "o", id), load: loads[id] }), { initialProps: { id: "A" } });
    await act(async () => {});
    rerender({ id: "B" });
    await act(async () => a.reject(new Error("velha")));
    expect(result.current).toMatchObject({ status: "loading", data: null, error: null });
  });
});

describe("useKeyedResource: revisita que perde o acesso, guarda de resposta atrasada, retry", () => {
  const status = (n) => ({ response: { status: n } });
  it.each([403, 404])("revisita que falha com %i: apaga a chave da memória e entra em error (nunca mantém o dado)", async (code) => {
    let mode = "ok";
    const load = async () => { if (mode === "fail") throw status(code); return "dado"; };
    const first = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 1), load }));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    first.unmount();
    mode = "fail";
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 1), load }));
    expect(result.current).toMatchObject({ status: "ready", isRefreshing: true });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current).toMatchObject({ data: null, refreshError: null });
    expect(result.current.error).toMatchObject({ status: code, forbidden: code === 403, notFound: code === 404 });
    mode = "ok";
    const again = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 1), load }));
    expect(again.result.current.status).toBe("loading");
  });
  it("revisita que falha com 500 mantém o dado (refreshError)", async () => {
    let mode = "ok";
    const load = async () => { if (mode === "fail") throw status(500); return "dado"; };
    const first = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 2), load }));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    first.unmount();
    mode = "fail";
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 2), load }));
    await waitFor(() => expect(result.current.refreshError).not.toBeNull());
    expect(result.current).toMatchObject({ status: "ready", data: "dado" });
  });
  it("a chave nova falha primeiro e a antiga responde depois: o bloco fica em error, nunca em loading eterno", async () => {
    const a = deferred(); const b = deferred();
    const loads = { A: () => a.promise, B: () => b.promise };
    const { result, rerender } = renderHook(({ id }) => useKeyedResource({ key: requestKey("c", "o", id), load: loads[id] }), { initialProps: { id: "A" } });
    await act(async () => {});
    rerender({ id: "B" });
    await act(async () => {});
    await act(async () => b.reject(status(500)));
    expect(result.current).toMatchObject({ status: "error", data: null });
    await act(async () => a.resolve("dado-A-velho"));
    expect(result.current).toMatchObject({ status: "error", data: null });
    expect(result.current.error.status).toBe(500);
  });
  it("retry depois de refreshError mantém o dado na tela (sem esqueleto) e atualiza no lugar", async () => {
    let mode = "ok"; let n = 0;
    const gate = deferred();
    const load = async () => { n += 1; if (mode === "fail") throw status(500); if (mode === "hold") return gate.promise; return "dado"; };
    const first = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 3), load }));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    first.unmount();
    mode = "fail";
    const { result } = renderHook(() => useKeyedResource({ key: requestKey("a", "o", 3), load }));
    await waitFor(() => expect(result.current.refreshError).not.toBeNull());
    mode = "hold";
    act(() => result.current.retry());
    expect(result.current).toMatchObject({ status: "ready", data: "dado" });
    await waitFor(() => expect(result.current.isRefreshing).toBe(true));
    expect(result.current.status).toBe("ready");
    await act(async () => gate.resolve("dado-novo"));
    expect(result.current).toMatchObject({ status: "ready", data: "dado-novo", isRefreshing: false, refreshError: null });
  });
});
});

describe("useKeyedResource: resposta de antes da mutação (B3)", () => {
  const KEY = () => requestKey("inv", "o1", 1);
  async function heldThenForgotten(forget) {
    const old = deferred();
    const first = renderHook(() => useKeyedResource({ key: KEY(), load: () => old.promise }));
    await act(async () => {}); // o pedido saiu
    forget(); // a mutação aconteceu enquanto a resposta velha estava no ar
    await act(async () => old.resolve("pre-mutacao"));
    first.unmount();
    // Quem abre a mesma chave depois NÃO pode receber a resposta de antes pela memória.
    const fresh = deferred();
    const second = renderHook(() => useKeyedResource({ key: KEY(), load: () => fresh.promise }));
    return { second, fresh };
  }

  it("forgetOrganization com a resposta no ar: ela não volta para a memória", async () => {
    const { second, fresh } = await heldThenForgotten(() => forgetOrganization("o1"));
    expect(second.result.current).toMatchObject({ status: "loading", data: null });
    await act(async () => fresh.resolve("pos-mutacao"));
    expect(second.result.current).toMatchObject({ status: "ready", data: "pos-mutacao" });
  });

  it("clearRequestMemory com a resposta no ar: ela não volta para a memória", async () => {
    const { second } = await heldThenForgotten(() => clearRequestMemory());
    expect(second.result.current).toMatchObject({ status: "loading", data: null });
  });

  it("a resposta de OUTRA organização, no ar durante o esquecimento de o1, continua valendo", async () => {
    const other = deferred();
    const key = requestKey("inv", "o2", 1);
    const first = renderHook(() => useKeyedResource({ key, load: () => other.promise }));
    await act(async () => {});
    forgetOrganization("o1");
    await act(async () => other.resolve("o2-ok"));
    first.unmount();
    const second = renderHook(() => useKeyedResource({ key, load: () => new Promise(() => {}) }));
    expect(second.result.current).toMatchObject({ status: "ready", data: "o2-ok" });
  });
});
