// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory, forgetOrganization } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useCardTransactions } from "../useCardTransactions.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card();
const page = (rows, total = rows.length) => ({ data: rows, pagination: { total, page: 1, limit: 20, pages: 1 } });
const tx = (id, o = {}) => ({ id, description: `Compra ${id}`, value: money(10 * id), date: "2026-11-05", ...o });
const summary = { total_income: null, total_expenses: money(30), breakdown: { by_category: [], by_month: [], by_invoice: [], by_week: [] } };

describe("useCardTransactions", () => {
  it("lista e resumo do mesmo recorte (fatura): dois pedidos com os mesmos filtros", async () => {
    http = installHttp([
      { match: /^\/transactions$/, reply: () => ok(page([tx(1), tx(2)])) },
      { match: /^\/transactions\/summary$/, reply: () => ok(summary) },
    ]);
    const { result } = renderHook(() => useCardTransactions({ organizationId: "o1", card: principal, invoiceId: 77 }));
    await waitFor(() => expect(result.current.list.status).toBe("ready"));
    await waitFor(() => expect(result.current.summary.status).toBe("ready"));
    expect(result.current.list.rows).toHaveLength(2);
    const [a, b] = http.calls;
    for (const c of [a, b]) expect(c.params).toMatchObject({ organization_id: "o1", credit_card_id: 1, invoice_id: 77 });
    expect(result.current.summary.breakdown).not.toBeNull();
  });
  it("o resumo falha e a lista continua; retry do resumo refaz só o resumo (contagem de pedidos)", async () => {
    let bad = true;
    http = installHttp([
      { match: /^\/transactions$/, reply: () => ok(page([tx(1)])) },
      { match: /^\/transactions\/summary$/, reply: () => (bad ? fail(500) : ok(summary)) },
    ]);
    const { result } = renderHook(() => useCardTransactions({ organizationId: "o2", card: principal }));
    await waitFor(() => expect(result.current.summary.status).toBe("error"));
    expect(result.current.list.status).toBe("ready");
    expect(result.current.list.rows).toHaveLength(1);
    const listCalls = http.count(/^\/transactions$/);
    bad = false;
    act(() => result.current.summary.retry());
    await waitFor(() => expect(result.current.summary.status).toBe("ready"));
    expect(http.count(/^\/transactions$/)).toBe(listCalls);
    expect(http.count(/^\/transactions\/summary$/)).toBe(2);
  });
  it("lista vazia é isEmpty; erro da lista é error (nunca vazio)", async () => {
    http = installHttp([
      { match: /^\/transactions$/, reply: (c) => (c.params.organization_id === "o-bad" ? fail(500) : ok(page([]))) },
      { match: /^\/transactions\/summary$/, reply: () => ok(summary) },
    ]);
    const empty = renderHook(() => useCardTransactions({ organizationId: "o-e", card: principal }));
    const bad = renderHook(() => useCardTransactions({ organizationId: "o-bad", card: principal }));
    await waitFor(() => expect(empty.result.current.list.status).toBe("ready"));
    await waitFor(() => expect(bad.result.current.list.status).toBe("error"));
    expect(empty.result.current.list.isEmpty).toBe(true);
    expect(bad.result.current.list.isEmpty).toBe(false);
  });
  it("troca de fatura com a lista anterior segurada: a velha nunca chega (recorte novo, esqueleto)", async () => {
    const slow = hold();
    http = installHttp([
      { match: /^\/transactions$/, reply: (c) => (c.params.invoice_id === 76 ? slow.reply() : ok(page([tx(7)]))) },
      { match: /^\/transactions\/summary$/, reply: () => ok(summary) },
    ]);
    const { result, rerender } = renderHook(({ inv }) => useCardTransactions({ organizationId: "o-s", card: principal, invoiceId: inv }), { initialProps: { inv: 76 } });
    rerender({ inv: 77 });
    expect(result.current.list).toMatchObject({ status: "loading", rows: [] });
    await waitFor(() => expect(result.current.list.rows.map((r) => r.id)).toEqual([7]));
    await act(async () => slow.release(ok(page([tx(1)]))));
    expect(result.current.list.rows.map((r) => r.id)).toEqual([7]);
  });
  it("sem recorte de fatura, não manda invoice_id (todas as faturas)", async () => {
    http = installHttp([{ match: /^\/transactions/, reply: () => ok(page([])) }]);
    renderHook(() => useCardTransactions({ organizationId: "o-all", card: principal, includeSummary: false }));
    await waitFor(() => expect(http.calls.length).toBeGreaterThan(0));
    expect("invoice_id" in http.calls[0].params).toBe(false);
    expect(http.count(/summary/)).toBe(0);
  });

  it("troca de organização: a memória da lista e a do resumo da outra não valem; forgetOrganization alcança as duas", async () => {
    const slow = hold();
    const routesFor = (listBody, sumBody) => [
      { match: /^\/transactions$/, reply: (c) => (c.params.organization_id === "o-1" ? ok(listBody) : slow.reply()) },
      { match: /^\/transactions\/summary$/, reply: (c) => (c.params.organization_id === "o-1" ? ok(sumBody) : slow.reply()) },
    ];
    http = installHttp(routesFor(page([tx(1)]), summary));
    const one = renderHook(() => useCardTransactions({ organizationId: "o-1", card: principal, invoiceId: 77 }));
    await waitFor(() => expect(one.result.current.list.status).toBe("ready"));
    await waitFor(() => expect(one.result.current.summary.status).toBe("ready"));
    const two = renderHook(() => useCardTransactions({ organizationId: "o-2", card: principal, invoiceId: 77 }));
    expect(two.result.current.list).toMatchObject({ status: "loading", rows: [] });
    expect(two.result.current.summary).toMatchObject({ status: "loading", breakdown: null });
    one.unmount(); two.unmount();
    forgetOrganization("o-1");
    const again = renderHook(() => useCardTransactions({ organizationId: "o-1", card: principal, invoiceId: 77 }));
    expect(again.result.current.list.status).toBe("loading");
    expect(again.result.current.summary.status).toBe("loading");
  });
});
