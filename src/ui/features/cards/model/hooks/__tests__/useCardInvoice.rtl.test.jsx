// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useCardInvoice } from "../useCardInvoice.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card();
const TODAY = "2026-12-01";

describe("useCardInvoice", () => {
  it("fatura do mês: normalizada com a situação derivada de today (fechamento passou = fechada)", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire()) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o1", card: principal, year: 2026, month: 11, today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.invoice).toMatchObject({ year: 2026, month: 11, status: "closed", totalCents: 163825, currency: "BRL" });
    expect(http.calls[0].params).toMatchObject({ organization_id: "o1", empty_as_null: true });
  });
  it("com today antes do fechamento a mesma fatura é aberta", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire()) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o1", card: principal, year: 2026, month: 11, today: "2026-11-27" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.invoice.status).toBe("open");
  });
  it("atual: pede /invoices/current", async () => {
    http = installHttp([{ match: /\/invoices\/current$/, reply: () => ok(invoiceWire()) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o1", card: principal, current: true, today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls[0].path).toBe("/credit-cards/1/invoices/current");
  });
  it("métricas e mudanças vão no mesmo pedido", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire()) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o1", card: principal, year: 2026, month: 11, includeMetrics: true, includeChanges: true }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0].params).toMatchObject({ include_metrics: true, include_changes: true });
  });
  it("sem lançamento (null) é vazio, não erro", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => ok(null) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o-empty", card: principal, year: 2026, month: 11 }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current).toMatchObject({ invoice: null, isEmpty: true });
  });
  it("erro é error e nunca vazio; 403 vem marcado", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => fail(500) }, { match: /\/invoices\/2026\/12$/, reply: () => fail(403) }]);
    const a = renderHook(() => useCardInvoice({ organizationId: "o-e", card: principal, year: 2026, month: 11 }));
    const b = renderHook(() => useCardInvoice({ organizationId: "o-e", card: principal, year: 2026, month: 12 }));
    await waitFor(() => expect(a.result.current.status).toBe("error"));
    await waitFor(() => expect(b.result.current.status).toBe("error"));
    expect(a.result.current).toMatchObject({ isEmpty: false, invoice: null });
    expect(a.result.current.error.forbidden).toBe(false);
    expect(b.result.current.error.forbidden).toBe(true);
  });
  it("total ausente chega null (nunca 0)", async () => {
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire({ total_amount: null })) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o-null", card: principal, year: 2026, month: 11 }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.invoice.totalCents).toBeNull();
  });
  it("last_reconciliation: null = nunca; ausente = desconhecido", async () => {
    http = installHttp([
      { match: /\/invoices\/2026\/10$/, reply: () => ok(invoiceWire({ month: "2026-10", last_reconciliation: null })) },
      { match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire()) },
    ]);
    const a = renderHook(() => useCardInvoice({ organizationId: "o-r", card: principal, year: 2026, month: 10 }));
    const b = renderHook(() => useCardInvoice({ organizationId: "o-r", card: principal, year: 2026, month: 11 }));
    await waitFor(() => expect(a.result.current.status).toBe("ready"));
    await waitFor(() => expect(b.result.current.status).toBe("ready"));
    expect(a.result.current.lastReconciliation).toBeNull();
    expect(b.result.current.lastReconciliation).toBeUndefined();
  });
  it("troca de fatura com a resposta anterior segurada: a velha nunca chega", async () => {
    const slow = hold();
    http = installHttp([
      { match: /\/invoices\/2026\/10$/, reply: () => slow.reply() },
      { match: /\/invoices\/2026\/11$/, reply: () => ok(invoiceWire({ total_amount: money(111) })) },
    ]);
    const { result, rerender } = renderHook(({ month }) => useCardInvoice({ organizationId: "o-s", card: principal, year: 2026, month }), { initialProps: { month: 10 } });
    rerender({ month: 11 });
    await waitFor(() => expect(result.current.invoice?.totalCents).toBe(11100));
    await act(async () => slow.release(ok(invoiceWire({ month: "2026-10", total_amount: money(999) }))));
    expect(result.current.invoice.totalCents).toBe(11100);
  });
  it("troca de cartão: o painel do anterior some na hora (loading, sem dado)", async () => {
    const slow = hold();
    http = installHttp([
      { match: /credit-cards\/1\/invoices\/2026\/11$/, reply: () => ok(invoiceWire()) },
      { match: /credit-cards\/2\/invoices\/2026\/11$/, reply: () => slow.reply() },
    ]);
    const { result, rerender } = renderHook(({ c }) => useCardInvoice({ organizationId: "o-c", card: c, year: 2026, month: 11 }), { initialProps: { c: card({ id: 1 }) } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ c: card({ id: 2 }) });
    expect(result.current).toMatchObject({ status: "loading", invoice: null });
  });
  it("troca de organização: a memória da outra não vale", async () => {
    const slow = hold();
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: (c) => (c.params.organization_id === "o-1" ? ok(invoiceWire()) : slow.reply()) }]);
    const one = renderHook(() => useCardInvoice({ organizationId: "o-1", card: principal, year: 2026, month: 11 }));
    await waitFor(() => expect(one.result.current.status).toBe("ready"));
    const two = renderHook(() => useCardInvoice({ organizationId: "o-2", card: principal, year: 2026, month: 11 }));
    expect(two.result.current).toMatchObject({ status: "loading", invoice: null });
  });
  it("retry refaz só este pedido", async () => {
    let bad = true;
    http = installHttp([{ match: /\/invoices\/2026\/11$/, reply: () => (bad ? fail(500) : ok(invoiceWire())) }]);
    const { result } = renderHook(() => useCardInvoice({ organizationId: "o-rt", card: principal, year: 2026, month: 11 }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    bad = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls).toHaveLength(2);
  });
});
