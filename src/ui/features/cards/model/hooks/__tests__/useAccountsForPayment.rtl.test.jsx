// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useAccountsForPayment } from "../useAccountsForPayment.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const acc = (id, o = {}) => ({ id, organization_id: "o1", name: `Conta ${id}`, type: "checking", currency: "BRL", initial_balance: 0, initial_date: "2026-01-01", is_active: true, include_in_total: true, created_at: "2026-01-01", ...o });
const accounts = [acc("acc-1"), acc("acc-2"), acc("acc-usd", { currency: "USD" }), acc("acc-late", { initial_date: "2026-11-20" }), acc("acc-off", { is_active: false })];
const principal = card({ account_id: "acc-1" });

describe("useAccountsForPayment (D104, N37)", () => {
  it("só contas da moeda do cartão, abertas até a data do pagamento e ativas", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => ok(accounts) }]);
    const { result } = renderHook(() => useAccountsForPayment({ organizationId: "o1", card: principal, paidDate: "2026-11-10" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.options.map((a) => a.id)).toEqual(["acc-1", "acc-2"]);
    expect(result.current.fallback).toBe(false);
  });
  it("mudar a data refiltra sem novo pedido: com a data depois da abertura a conta aparece", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => ok(accounts) }]);
    const { result, rerender } = renderHook(({ d }) => useAccountsForPayment({ organizationId: "o1", card: principal, paidDate: d }), { initialProps: { d: "2026-11-10" } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ d: "2026-11-25" });
    expect(result.current.options.map((a) => a.id)).toEqual(["acc-1", "acc-2", "acc-late"]);
    expect(http.calls).toHaveLength(1);
  });
  it("conta aberta exatamente na data do pagamento entra", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => ok(accounts) }]);
    const { result } = renderHook(() => useAccountsForPayment({ organizationId: "o1", card: principal, paidDate: "2026-11-20" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.options.map((a) => a.id)).toContain("acc-late");
  });
  it("cartão em dólar: só conta em dólar (nunca BRL)", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => ok(accounts) }]);
    const { result } = renderHook(() => useAccountsForPayment({ organizationId: "o1", card: card({ id: 5, currency: "USD", account_id: "acc-usd" }), paidDate: "2026-11-10" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.options.map((a) => a.id)).toEqual(["acc-usd"]);
  });
  it("a lista falhou: só a conta do cartão (sem mensagem), marcada fallback; sem conta no cartão, vazio", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => fail(500) }]);
    const a = renderHook(() => useAccountsForPayment({ organizationId: "o-f", card: principal, paidDate: "2026-11-10" }));
    const b = renderHook(() => useAccountsForPayment({ organizationId: "o-f", card: card({ account_id: null }), paidDate: "2026-11-10" }));
    await waitFor(() => expect(a.result.current.status).toBe("error"));
    await waitFor(() => expect(b.result.current.status).toBe("error"));
    expect(a.result.current).toMatchObject({ fallback: true });
    expect(a.result.current.options.map((o) => o.id)).toEqual(["acc-1"]);
    expect(b.result.current.options).toEqual([]);
  });
  it("troca de organização com a lista anterior segurada: as contas da outra nunca chegam", async () => {
    const slow = hold();
    http = installHttp([{ match: /^\/accounts$/, reply: (c) => (c.params.organization_id === "org-A" ? slow.reply() : ok([acc("acc-b")])) }]);
    const { result, rerender } = renderHook(({ org }) => useAccountsForPayment({ organizationId: org, card: principal, paidDate: "2026-11-10" }), { initialProps: { org: "org-A" } });
    rerender({ org: "org-B" });
    await waitFor(() => expect(result.current.options.map((a) => a.id)).toEqual(["acc-b"]));
    await act(async () => slow.release(ok([acc("acc-a")])));
    expect(result.current.options.map((a) => a.id)).toEqual(["acc-b"]);
  });

  it("nenhuma conta serve (todas abertas depois da data): só a conta do cartão (D104), nunca lista vazia nem outra conta", async () => {
    http = installHttp([{ match: /^\/accounts$/, reply: () => ok([acc("acc-late", { initial_date: "2026-11-20" }), acc("acc-usd", { currency: "USD" })]) }]);
    const { result } = renderHook(() => useAccountsForPayment({ organizationId: "o-none", card: principal, paidDate: "2026-11-10" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.options.map((o) => o.id)).toEqual(["acc-1"]);
  });
});
