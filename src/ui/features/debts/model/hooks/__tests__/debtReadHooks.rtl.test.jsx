// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../../../../cards/model/hooks/requestKey.js";
import { useDebts } from "../useDebts.js";
import { useDebt } from "../useDebt.js";
import { useDebtSchedule } from "../useDebtSchedule.js";
import { useDebtEvents } from "../useDebtEvents.js";
import { notifyDebtChanged } from "../debtInvalidation.js";
import { fail, hold, installHttp, ok } from "./debtHttpDouble.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => { cleanup(); http?.uninstall(); http = null; clearRequestMemory(); });

const list = (tag) => ({ items: [{ id: `debt-${tag}`, description: `Dívida ${tag}` }], families: [], totals: {} });

describe("useDebts (E1)", () => {
  it("pede a lista da organização com status e ordem, e entrega pronta", async () => {
    http = installHttp([{ match: /^\/debts$/, reply: (c) => ok(list(c.params.organization_id)) }]);
    const { result } = renderHook(() => useDebts({ organizationId: "org-a", status: "closed", sort: "cost" }));
    expect(result.current).toMatchObject({ status: "loading", data: null });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.data.items[0].id).toBe("debt-org-a");
    expect(http.calls[0].params).toEqual({ organization_id: "org-a", status: "closed", sort: "cost" });
  });

  it("R-G15: sem organização não pede nada (idle)", async () => {
    http = installHttp([{ match: /^\/debts$/, reply: () => ok(list("x")) }]);
    const { result } = renderHook(() => useDebts({ organizationId: null }));
    await act(async () => {});
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("R-G15: resposta atrasada da organização anterior é descartada", async () => {
    const slowA = hold();
    http = installHttp([{ match: /^\/debts$/, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok(list("org-b"))) }]);
    const { result, rerender } = renderHook(({ org }) => useDebts({ organizationId: org }), { initialProps: { org: "org-a" } });
    await act(async () => {});
    rerender({ org: "org-b" });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("debt-org-b"));
    await act(async () => slowA.release(ok(list("org-a"))));
    await act(async () => {});
    expect(result.current).toMatchObject({ status: "ready", isRefreshing: false });
    expect(result.current.data.items[0].id).toBe("debt-org-b");
  });

  it("R-G15: a memória é por organização: trocar de organização nunca mostra a lista da outra", async () => {
    const slowB = hold();
    http = installHttp([{ match: /^\/debts$/, reply: (c) => (c.params.organization_id === "org-a" ? ok(list("org-a")) : slowB.reply()) }]);
    const seen = [];
    const { result, rerender } = renderHook(({ org }) => { const r = useDebts({ organizationId: org }); seen.push(r.data?.items[0].id ?? null); return r; }, { initialProps: { org: "org-a" } });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("debt-org-a"));
    seen.length = 0;
    rerender({ org: "org-b" });
    await act(async () => {});
    expect(result.current).toMatchObject({ status: "loading", data: null });
    expect(seen).not.toContain("debt-org-a");
    await act(async () => slowB.release(ok(list("org-b"))));
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("debt-org-b"));
  });

  it("erro vira error (nunca lista vazia) e retry refaz", async () => {
    let n = 0;
    http = installHttp([{ match: /^\/debts$/, reply: () => { n += 1; return n === 1 ? fail(500) : ok(list("ok")); } }]);
    const { result } = renderHook(() => useDebts({ organizationId: "org-a" }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.data).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
  });
});

describe("useDebt (E3) e useDebtSchedule (E6)", () => {
  it("pede o detalhe pelo id, na organização", async () => {
    http = installHttp([{ match: /^\/debts\/d-1$/, reply: (c) => ok({ id: "d-1", org: c.params.organization_id }) }]);
    const { result } = renderHook(() => useDebt({ organizationId: "org-a", debtId: "d-1" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.data).toEqual({ id: "d-1", org: "org-a" });
  });

  it("R-G15: trocar de organização nunca mostra a dívida da outra e descarta a resposta atrasada", async () => {
    const slowB = hold();
    http = installHttp([{ match: /^\/debts\/d-1$/, reply: (c) => (c.params.organization_id === "org-a" ? ok({ id: "d-1", org: "org-a" }) : slowB.reply()) }]);
    const seen = [];
    const { result, rerender } = renderHook(({ org }) => { const r = useDebt({ organizationId: org, debtId: "d-1" }); seen.push(r.data?.org ?? null); return r; }, { initialProps: { org: "org-a" } });
    await waitFor(() => expect(result.current.data?.org).toBe("org-a"));
    seen.length = 0;
    rerender({ org: "org-b" });
    await act(async () => {});
    expect(result.current).toMatchObject({ status: "loading", data: null });
    expect(seen).not.toContain("org-a");
    await act(async () => slowB.release(ok({ id: "d-1", org: "org-b" })));
    await waitFor(() => expect(result.current.data?.org).toBe("org-b"));
    expect(http.calls.map((c) => c.params.organization_id)).toEqual(["org-a", "org-b"]);
  });

  it("404 é notFound (a tela mostra 'não encontrada'), sem dado", async () => {
    http = installHttp([{ match: /^\/debts\/d-x$/, reply: () => fail(404, { error: "DEBT_NOT_FOUND", params: {} }) }]);
    const { result } = renderHook(() => useDebt({ organizationId: "org-a", debtId: "d-x" }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error.notFound).toBe(true);
    expect(result.current.data).toBeNull();
  });

  it("sem id não pede nada", async () => {
    http = installHttp([]);
    const { result } = renderHook(() => useDebt({ organizationId: "org-a", debtId: null }));
    await act(async () => {});
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("cronograma: caminho E6 e resposta atrasada da organização anterior descartada", async () => {
    const slowA = hold();
    http = installHttp([{ match: /^\/debts\/d-1\/schedule$/, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok({ rows: ["B"] })) }]);
    const { result, rerender } = renderHook(({ org }) => useDebtSchedule({ organizationId: org, debtId: "d-1" }), { initialProps: { org: "org-a" } });
    await act(async () => {});
    rerender({ org: "org-b" });
    await waitFor(() => expect(result.current.data).toEqual({ rows: ["B"] }));
    await act(async () => slowA.release(ok({ rows: ["A"] })));
    await act(async () => {});
    expect(result.current.data).toEqual({ rows: ["B"] });
  });
});

describe("useDebtEvents (E7)", () => {
  const page = (seqs, next) => ({ items: seqs.map((s) => ({ id: `e${s}`, sequence: s })), next_before_sequence: next });

  it("1ª página, depois 'carregar mais' com before_sequence; sem cursor, acabou", async () => {
    http = installHttp([{ match: /^\/debts\/d-1\/events$/, reply: (c) => ok(c.params.before_sequence === 8 ? page([7, 6], null) : page([10, 9, 8], 8)) }]);
    const { result } = renderHook(() => useDebtEvents({ organizationId: "org-a", debtId: "d-1", limit: 3 }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.items.map((e) => e.sequence)).toEqual([10, 9, 8]);
    expect(result.current.hasMore).toBe(true);
    expect(http.calls[0].params).toEqual({ organization_id: "org-a", limit: 3 });
    await act(async () => { await result.current.loadMore(); });
    expect(http.calls[1].params).toEqual({ organization_id: "org-a", limit: 3, before_sequence: 8 });
    expect(result.current.items.map((e) => e.sequence)).toEqual([10, 9, 8, 7, 6]);
    expect(result.current.hasMore).toBe(false);
  });

  it("'carregar mais' que volta depois da troca de organização é descartado", async () => {
    const slowMore = hold();
    http = installHttp([{
      match: /^\/debts\/d-1\/events$/,
      reply: (c) => {
        if (c.params.before_sequence === 8) return slowMore.reply();
        return ok(c.params.organization_id === "org-a" ? page([10, 9, 8], 8) : page([3], null));
      },
    }]);
    const { result, rerender } = renderHook(({ org }) => useDebtEvents({ organizationId: org, debtId: "d-1" }), { initialProps: { org: "org-a" } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    let pending;
    act(() => { pending = result.current.loadMore(); });
    expect(result.current.loadingMore).toBe(true);
    rerender({ org: "org-b" });
    await waitFor(() => expect(result.current.items.map((e) => e.id)).toEqual(["e3"]));
    await act(async () => { slowMore.release(ok(page([7, 6], null))); await pending; });
    expect(result.current.items.map((e) => e.id)).toEqual(["e3"]);
    expect(result.current.loadingMore).toBe(false);
  });

  it("falha do 'carregar mais' mantém a 1ª página e expõe loadMoreError", async () => {
    http = installHttp([{ match: /^\/debts\/d-1\/events$/, reply: (c) => (c.params.before_sequence ? fail(500) : ok(page([10], 9))) }]);
    const { result } = renderHook(() => useDebtEvents({ organizationId: "org-a", debtId: "d-1" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => { await result.current.loadMore(); });
    expect(result.current.items.map((e) => e.sequence)).toEqual([10]);
    expect(result.current.loadMoreError?.status).toBe(500);
    expect(result.current.hasMore).toBe(true);
  });
});

describe("notifyDebtChanged: atualização entre instâncias (só da mesma organização)", () => {
  const detail = (c) => ok({ id: "d-1", org: c.params.organization_id, n: http.calls.length });
  const countOf = (re) => http.count(re);

  it("useDebt refaz o pedido quando a dívida (ou a organização inteira) muda; nunca para outra organização ou outra dívida", async () => {
    http = installHttp([{ match: /^\/debts\/d-1$/, reply: detail }]);
    const { result } = renderHook(() => useDebt({ organizationId: "org-a", debtId: "d-1" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(countOf(/^\/debts\/d-1$/)).toBe(1);

    await act(async () => notifyDebtChanged("org-b", "d-1"));
    await act(async () => notifyDebtChanged("org-a", "d-2"));
    expect(countOf(/^\/debts\/d-1$/)).toBe(1);

    await act(async () => notifyDebtChanged("org-a", "d-1"));
    await waitFor(() => expect(countOf(/^\/debts\/d-1$/)).toBe(2));
    await act(async () => notifyDebtChanged("org-a"));
    await waitFor(() => expect(countOf(/^\/debts\/d-1$/)).toBe(3));
    expect(result.current.status).toBe("ready");
    expect(result.current.data.org).toBe("org-a");
  });

  it("useDebts (lista) refaz em qualquer mudança da própria organização, não na de outra", async () => {
    http = installHttp([{ match: /^\/debts$/, reply: (c) => ok(list(c.params.organization_id)) }]);
    const { result } = renderHook(() => useDebts({ organizationId: "org-a" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => notifyDebtChanged("org-b"));
    expect(countOf(/^\/debts$/)).toBe(1);
    await act(async () => notifyDebtChanged("org-a", "qualquer-d"));
    await waitFor(() => expect(countOf(/^\/debts$/)).toBe(2));
  });

  it("cronograma e histórico da dívida também refazem; depois de desmontar, nada mais é pedido", async () => {
    http = installHttp([
      { match: /^\/debts\/d-1\/schedule$/, reply: () => ok({ rows: [] }) },
      { match: /^\/debts\/d-1\/events$/, reply: () => ok({ items: [], next_before_sequence: null }) },
    ]);
    const schedule = renderHook(() => useDebtSchedule({ organizationId: "org-a", debtId: "d-1" }));
    const events = renderHook(() => useDebtEvents({ organizationId: "org-a", debtId: "d-1" }));
    await waitFor(() => expect(schedule.result.current.status).toBe("ready"));
    await waitFor(() => expect(events.result.current.status).toBe("ready"));
    await act(async () => notifyDebtChanged("org-a", "d-1"));
    await waitFor(() => expect(countOf(/schedule$/)).toBe(2));
    await waitFor(() => expect(countOf(/events$/)).toBe(2));
    schedule.unmount();
    events.unmount();
    await act(async () => notifyDebtChanged("org-a", "d-1"));
    expect(countOf(/schedule$/)).toBe(2);
    expect(countOf(/events$/)).toBe(2);
  });

  it("notifyDebtChanged esquece a memória da organização: uma tela montada depois nunca mostra o número de antes do Desfazer", async () => {
    let version = 1;
    http = installHttp([{ match: /^\/debts\/d-1$/, reply: (c) => ok({ id: "d-1", org: c.params.organization_id, version }) }]);
    const first = renderHook(() => useDebt({ organizationId: "org-a", debtId: "d-1" }));
    await waitFor(() => expect(first.result.current.data?.version).toBe(1));
    first.unmount();
    // Sem a notificação, a revisita mostraria a memória (versão 1) como pronta.
    version = 2;
    await act(async () => notifyDebtChanged("org-a", "d-1"));
    const second = renderHook(() => useDebt({ organizationId: "org-a", debtId: "d-1" }));
    expect(second.result.current).toMatchObject({ status: "loading", data: null });
    await waitFor(() => expect(second.result.current.data?.version).toBe(2));
  });

  it("e não esquece a memória de outra organização", async () => {
    http = installHttp([{ match: /^\/debts\/d-1$/, reply: (c) => ok({ id: "d-1", org: c.params.organization_id }) }]);
    const first = renderHook(() => useDebt({ organizationId: "org-b", debtId: "d-1" }));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    first.unmount();
    await act(async () => notifyDebtChanged("org-a", "d-1"));
    const again = renderHook(() => useDebt({ organizationId: "org-b", debtId: "d-1" }));
    expect(again.result.current).toMatchObject({ status: "ready", isRefreshing: true });
  });
});
