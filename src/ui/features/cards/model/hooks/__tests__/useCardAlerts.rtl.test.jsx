// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import futuros from "../../../../../../api/__fixtures__/card_future_commitments.example.json";
import { useCardAlerts } from "../useCardAlerts.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const TODAY = "2026-11-27";
const principal = card({ id: 1, description: "Principal", last4: "4821" });
const loja = card({ id: 2, description: "Loja", last4: "7710", credit_limit: money(1000), used_limit: money(845.17) });
const overdueBody = { count: 1, total_amount: { amount: "315.76", currency: "BRL" }, by_currency: [], oldest_due_date: "2026-11-17", items: [{ credit_card_id: 2, card_name: "Loja", invoice_id: 9, month: "2026-11", due_date: "2026-11-17", amount: { amount: "315.76", currency: "BRL" }, days_overdue: 10 }] };
const routes = (o = {}) => [
  { match: /\/credit-cards\/overdue-invoices$/, reply: () => o.overdue ?? ok(overdueBody) },
  { match: /\/credit-cards\/1\/invoices\/current$/, reply: () => o.cur1 ?? ok(invoiceWire({ status: "open" })) },
  { match: /\/credit-cards\/2\/invoices\/current$/, reply: () => o.cur2 ?? ok(invoiceWire({ month: "2026-12", closing_date: "2026-12-10", due_date: "2026-12-17", total_amount: money(529.41) })) },
  { match: /\/credit-cards\/1\/future-commitments$/, reply: () => o.fut1 ?? ok(structuredClone(futuros)) },
  { match: /\/credit-cards\/2\/future-commitments$/, reply: () => o.fut2 ?? ok({ ...structuredClone(futuros), by_invoice: [], ending_soon: [] }) },
];

describe("useCardAlerts (N43a)", () => {
  it("junta as fontes: a fatura vencida da Loja entra como Urgente, com valor e dias", async () => {
    http = installHttp(routes());
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o1", cards: [principal, loja], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const urgent = result.current.alerts.filter((a) => a.level === "urgent");
    expect(urgent).toHaveLength(1);
    expect(urgent[0]).toMatchObject({ cardName: "Loja", text: "Fatura de novembro vencida" });
    expect(urgent[0].detail).toBe("R$ 315,76 · venceu em 17/11, há 10 dias");
    expect(result.current.partial).toBe(false);
  });
  it("uma fonte falhou: os outros avisos saem e partial avisa (nunca 'nada pedindo atenção')", async () => {
    http = installHttp(routes({ fut1: fail(500) }));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o2", cards: [principal, loja], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.alerts.some((a) => a.kind === "overdue")).toBe(true);
    expect(result.current.partial).toBe(true);
    expect(result.current.failedSources).toEqual(["future:1"]);
    expect(result.current.isEmpty).toBe(false);
  });
  it("a fonte de vencidas falhou: sem aviso de vencida inventado, e partial", async () => {
    http = installHttp(routes({ overdue: fail(500) }));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o3", cards: [loja], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.alerts.some((a) => a.kind === "overdue")).toBe(false);
    expect(result.current.failedSources).toContain("overdue");
    expect(result.current.partial).toBe(true);
  });
  it("todas as fontes falharam: error", async () => {
    http = installHttp(routes({ overdue: fail(500), cur1: fail(500), fut1: fail(500) }));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o4", cards: [principal], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.alerts).toEqual([]);
    expect(result.current.isEmpty).toBe(false);
  });
  it("tudo respondeu e sem aviso: isEmpty (a tela diz 'Nada pedindo sua atenção agora.')", async () => {
    http = installHttp(routes({ overdue: ok({ ...overdueBody, count: 0, items: [] }), fut1: ok({ ...structuredClone(futuros), ending_soon: [], by_invoice: [] }) }));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o5", cards: [card({ id: 1, credit_limit: money(8000), used_limit: money(100) })], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current).toMatchObject({ isEmpty: true, partial: false });
  });
  it("cartão arquivado não gera pedido nem aviso", async () => {
    http = installHttp(routes());
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o6", cards: [principal, card({ id: 2, archived_at: "2026-10-01" })], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls.some((c) => /credit-cards\/2\//.test(c.path))).toBe(false);
    expect(result.current.alerts.some((a) => a.kind === "overdue")).toBe(false);
  });
  it("troca de organização com a resposta anterior segurada: os avisos da outra nunca chegam", async () => {
    const slow = hold();
    http = installHttp([
      { match: /\/credit-cards\/overdue-invoices$/, reply: (c) => (c.params.organization_id === "org-A" ? slow.reply() : ok({ ...overdueBody, count: 0, items: [] })) },
      ...routes().slice(1),
    ]);
    const { result, rerender } = renderHook(({ org }) => useCardAlerts({ organizationId: org, cards: [loja], today: TODAY }), { initialProps: { org: "org-A" } });
    rerender({ org: "org-B" });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => slow.release(ok(overdueBody)));
    expect(result.current.alerts.some((a) => a.kind === "overdue")).toBe(false);
  });
  it("retry refaz os pedidos dos avisos (e só deles)", async () => {
    let bad = true;
    http = installHttp(routes().map((r) => ({ ...r, reply: (c) => (bad ? fail(500) : r.reply(c)) })));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o-rt", cards: [principal], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    const before = http.calls.length;
    bad = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls.length - before).toBe(3);
  });

  it("uma fonte FALHA e as outras respondem sem aviso: isEmpty false e partial true (nunca 'nada pedindo atenção')", async () => {
    http = installHttp(routes({ overdue: ok({ ...overdueBody, count: 0, items: [] }), fut1: fail(500) }));
    const { result } = renderHook(() => useCardAlerts({ organizationId: "o-pf", cards: [card({ id: 1, credit_limit: money(8000), used_limit: money(100) })], today: TODAY }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.alerts).toEqual([]);
    expect(result.current.partial).toBe(true);
    expect(result.current.isEmpty).toBe(false);
  });

  it("a ordem dos avisos de mesmo nível e tipo é a da carteira (a ordem de `cards`)", async () => {
    const both = { ...overdueBody, count: 2, items: [overdueBody.items[0], { ...overdueBody.items[0], credit_card_id: 1, card_name: "Principal", invoice_id: 8 }] };
    const names = async (cards, org) => {
      http?.uninstall();
      http = installHttp(routes({ overdue: ok(both) }));
      const { result } = renderHook(() => useCardAlerts({ organizationId: org, cards, today: TODAY }));
      await waitFor(() => expect(result.current.status).toBe("ready"));
      return result.current.alerts.filter((a) => a.kind === "overdue").map((a) => a.cardName);
    };
    expect(await names([loja, principal], "o-ord1")).toEqual(["Loja", "Principal"]);
    expect(await names([principal, loja], "o-ord2")).toEqual(["Principal", "Loja"]);
  });
});
