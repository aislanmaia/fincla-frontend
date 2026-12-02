// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory, forgetOrganization } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import exemplo from "../../../../../../api/__fixtures__/recurring_charges.example.json";
import { useRecurringCharges } from "../useRecurringCharges.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card();

describe("useRecurringCharges", () => {
  it("entrega itens, avisos e totais com a moeda; locale vai no pedido", async () => {
    http = installHttp([{ match: /\/recurring-charges$/, reply: () => ok(structuredClone(exemplo)) }]);
    const { result } = renderHook(() => useRecurringCharges({ organizationId: "o1", card: principal }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.items).toHaveLength(5);
    expect(result.current.alerts.map((a) => a.type)).toEqual(["price_increase", "renews_soon", "low_usage", "stopped"]);
    expect(result.current.totals.monthly).toEqual({ amount: "238.10", currency: "BRL" });
    expect(result.current.otherAccountsCount).toBe(2);
    expect(http.calls[0].params).toMatchObject({ organization_id: "o1", locale: "pt-BR" });
  });
  it("sem itens e sem avisos: isEmpty; falha: error e NUNCA 'nenhum aviso'", async () => {
    http = installHttp([{ match: /\/recurring-charges$/, reply: (c) => (c.params.organization_id === "o-bad" ? fail(500) : ok({ ...structuredClone(exemplo), items: [], alerts: [] })) }]);
    const empty = renderHook(() => useRecurringCharges({ organizationId: "o-e", card: principal }));
    const bad = renderHook(() => useRecurringCharges({ organizationId: "o-bad", card: principal }));
    await waitFor(() => expect(empty.result.current.status).toBe("ready"));
    await waitFor(() => expect(bad.result.current.status).toBe("error"));
    expect(empty.result.current.isEmpty).toBe(true);
    expect(bad.result.current.isEmpty).toBe(false);
    expect(bad.result.current.alerts).toEqual([]);
  });
  it("troca de cartão com a resposta anterior segurada: a velha nunca chega", async () => {
    const slow = hold();
    http = installHttp([
      { match: /credit-cards\/1\/recurring-charges$/, reply: () => slow.reply() },
      { match: /credit-cards\/2\/recurring-charges$/, reply: () => ok({ ...structuredClone(exemplo), card_id: 2, items: [], alerts: [] }) },
    ]);
    const { result, rerender } = renderHook(({ c }) => useRecurringCharges({ organizationId: "o-s", card: c }), { initialProps: { c: card({ id: 1 }) } });
    rerender({ c: card({ id: 2 }) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => slow.release(ok(structuredClone(exemplo))));
    expect(result.current.items).toEqual([]);
  });
  it("retry refaz só este pedido", async () => {
    let bad = true;
    http = installHttp([{ match: /\/recurring-charges$/, reply: () => (bad ? fail(500) : ok(structuredClone(exemplo))) }]);
    const { result } = renderHook(() => useRecurringCharges({ organizationId: "o-rt", card: principal }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    bad = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(http.calls).toHaveLength(2);
  });

  it("troca de organização: a memória da outra não vale, e forgetOrganization alcança a chave", async () => {
    const slow = hold();
    http = installHttp([{ match: /\/recurring-charges$/, reply: (c) => (c.params.organization_id === "o-1" ? ok(structuredClone(exemplo)) : slow.reply()) }]);
    const one = renderHook(() => useRecurringCharges({ organizationId: "o-1", card: principal }));
    await waitFor(() => expect(one.result.current.status).toBe("ready"));
    const two = renderHook(() => useRecurringCharges({ organizationId: "o-2", card: principal }));
    expect(two.result.current).toMatchObject({ status: "loading", data: null });
    one.unmount(); two.unmount();
    forgetOrganization("o-1");
    const again = renderHook(() => useRecurringCharges({ organizationId: "o-1", card: principal }));
    expect(again.result.current).toMatchObject({ status: "loading", data: null });
  });
});
