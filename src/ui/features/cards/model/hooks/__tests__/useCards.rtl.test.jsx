// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useCards } from "../useCards.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const list = [card({ id: 1 }), card({ id: 2, description: "Loja" }), card({ id: 3, description: "Velho", archived_at: "2026-10-01" })];

describe("useCards", () => {
  it("entrega ativos; arquivados só quando pedidos (a forma da chamada já existe)", async () => {
    http = installHttp([{ match: /^\/credit-cards$/, reply: () => ok(list) }]);
    const { result } = renderHook(() => useCards({ organizationId: "o1" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.active.map((c) => c.id)).toEqual([1, 2]);
    expect(result.current.archived).toEqual([]);
    const withArchived = renderHook(() => useCards({ organizationId: "o1", includeArchived: true }));
    await waitFor(() => expect(withArchived.result.current.status).toBe("ready"));
    expect(withArchived.result.current.archived.map((c) => c.id)).toEqual([3]);
  });
  it("lista vazia é ready+vazia; falha é error e nunca '0 cartões'", async () => {
    http = installHttp([{ match: /^\/credit-cards$/, reply: () => ok([]) }]);
    const empty = renderHook(() => useCards({ organizationId: "o-vazia" }));
    await waitFor(() => expect(empty.result.current.status).toBe("ready"));
    expect(empty.result.current.summary.state).toBe("empty");
    http.uninstall();
    http = installHttp([{ match: /^\/credit-cards$/, reply: () => fail(500) }]);
    const broken = renderHook(() => useCards({ organizationId: "o-erro" }));
    await waitFor(() => expect(broken.result.current.status).toBe("error"));
    expect(broken.result.current.cards).toBeNull();
    expect(broken.result.current.active).toEqual([]);
  });
  it("troca de organização com a resposta da anterior segurada: nunca entrega o dado velho", async () => {
    const slow = hold();
    http = installHttp([{ match: /^\/credit-cards$/, reply: (c) => (c.params.organization_id === "org-A" ? slow.reply() : ok([card({ id: 9, description: "Da B" })])) }]);
    const { result, rerender } = renderHook(({ org }) => useCards({ organizationId: org }), { initialProps: { org: "org-A" } });
    rerender({ org: "org-B" });
    await waitFor(() => expect(result.current.cards?.[0]?.description).toBe("Da B"));
    await act(async () => slow.release(ok([card({ id: 1, description: "Da A (velha)" })])));
    expect(result.current.cards.map((c) => c.description)).toEqual(["Da B"]);
  });
  it("retry refaz só a lista (1 pedido a mais)", async () => {
    let fails = true;
    http = installHttp([{ match: /^\/credit-cards$/, reply: () => (fails ? fail(500) : ok(list)) }]);
    const { result } = renderHook(() => useCards({ organizationId: "o-retry" }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    fails = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls).toHaveLength(2);
  });
  it("sem organização: nada é pedido", () => {
    http = installHttp([]);
    const { result } = renderHook(() => useCards({ organizationId: null }));
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("includeArchived leva include_archived=true ao servidor; sem ele o pedido não leva o parâmetro", async () => {
    http = installHttp([{ match: /^\/credit-cards$/, reply: () => ok(list) }]);
    const a = renderHook(() => useCards({ organizationId: "o-ia" }));
    await waitFor(() => expect(a.result.current.status).toBe("ready"));
    expect(http.calls[0].params.include_archived).toBeUndefined();
    const b = renderHook(() => useCards({ organizationId: "o-ia", includeArchived: true }));
    await waitFor(() => expect(b.result.current.status).toBe("ready"));
    expect(http.calls[1].params.include_archived).toBe(true);
  });
});
