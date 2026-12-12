// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearRequestMemory } from "../../../../cards/model/hooks/requestKey.js";
import { usePayoffEstimate } from "../usePayoffEstimate.js";
import { fail, hold, installHttp, ok } from "./debtHttpDouble.js";

let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers(); });
afterEach(() => { http?.uninstall(); http = null; vi.useRealTimers(); clearRequestMemory(); });

const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const ESTIMATE = /^\/debts\/d-1\/payoff-estimate$/;
const estimate = (tag) => ({ amount: { amount: "50139.00", currency: "BRL" }, tag });

describe("usePayoffEstimate (E25)", () => {
  it("sem data: idle, nada é pedido", async () => {
    http = installHttp([{ match: ESTIMATE, reply: () => ok(estimate("x")) }]);
    const { result } = renderHook(() => usePayoffEstimate({ organizationId: "org-a", debtId: "d-1", on: null }));
    await tick(500);
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("GET E25 com organização e on, na hora (a data muda por escolha, não por tecla)", async () => {
    http = installHttp([{ match: ESTIMATE, reply: (c) => ok(estimate(c.params.on)) }]);
    const { result } = renderHook(() => usePayoffEstimate({ organizationId: "org-a", debtId: "d-1", on: "2026-12-20" }));
    await tick(0);
    expect(http.calls[0]).toMatchObject({ method: "GET", params: { organization_id: "org-a", on: "2026-12-20" } });
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: estimate("2026-12-20") });
  });

  it("outra data cancela o pedido anterior e só a nova chega", async () => {
    const first = hold();
    http = installHttp([{ match: ESTIMATE, reply: (c) => (c.params.on === "2026-12-20" ? first.reply() : ok(estimate(c.params.on))) }]);
    const { result, rerender } = renderHook(({ on }) => usePayoffEstimate({ organizationId: "org-a", debtId: "d-1", on }), { initialProps: { on: "2026-12-20" } });
    await tick(0);
    rerender({ on: "2027-01-10" });
    expect(http.calls[0].signal.aborted).toBe(true);
    await tick(0);
    await act(async () => first.release(ok(estimate("2026-12-20"))));
    await tick(0);
    expect(result.current.data).toEqual(estimate("2027-01-10"));
  });

  it("R-G15: resposta da organização anterior descartada; nada dela aparece", async () => {
    const slowA = hold();
    http = installHttp([{ match: ESTIMATE, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok(estimate("B"))) }]);
    const { result, rerender } = renderHook(({ org }) => usePayoffEstimate({ organizationId: org, debtId: "d-1", on: "2026-12-20" }), { initialProps: { org: "org-a" } });
    await tick(0);
    rerender({ org: "org-b" });
    expect(result.current).toMatchObject({ status: "loading", data: null, previous: null });
    await tick(0);
    await act(async () => slowA.release(ok(estimate("A"))));
    await tick(0);
    expect(result.current.data).toEqual(estimate("B"));
  });

  it("422 (data no passado) vira erro com o código", async () => {
    http = installHttp([{ match: ESTIMATE, reply: () => fail(422, { error: "DEBT_SCENARIO_INVALID", params: { reason: "past" } }) }]);
    const { result } = renderHook(() => usePayoffEstimate({ organizationId: "org-a", debtId: "d-1", on: "2020-01-01" }));
    await tick(0);
    await tick(0);
    expect(result.current.status).toBe("error");
    expect(result.current.error).toMatchObject({ status: 422, code: "DEBT_SCENARIO_INVALID" });
  });
});
