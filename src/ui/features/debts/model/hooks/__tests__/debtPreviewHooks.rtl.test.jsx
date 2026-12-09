// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearRequestMemory } from "../../../../cards/model/hooks/requestKey.js";
import { usePayoffScenario } from "../usePayoffScenario.js";
import { usePrepaymentPreview } from "../usePrepaymentPreview.js";
import { useSettlePreview } from "../useSettlePreview.js";
import { usePreviewRequest } from "../usePreviewRequest.js";
import { fail, hold, installHttp, ok } from "./debtHttpDouble.js";

let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers(); });
afterEach(() => { http?.uninstall(); http = null; vi.useRealTimers(); clearRequestMemory(); });

const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const extra = (amount) => ({ extra_payments: [{ type: "one_off", on: "2027-01-10", amount }], settle_on: null, penalty: null });
const scenario = (tag) => ({ supported: true, reasons: [], as_of: "2026-12-09", scenarios: { reduce_term: { tag } }, calculation: { status: "calculated" } });
const SCENARIO = /^\/debts\/d-1\/payoff-scenarios$/;

describe("usePayoffScenario (E26): debounce de 400 ms + AbortController", () => {
  it("sem corpo (nenhum valor digitado): idle, nada é pedido", async () => {
    http = installHttp([{ match: SCENARIO, reply: () => ok(scenario("x")) }]);
    const { result } = renderHook(() => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body: null }));
    await tick(1000);
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });

  it("digitação: só um pedido, 400 ms depois da última tecla, com o último valor", async () => {
    http = installHttp([{ match: SCENARIO, reply: (c) => ok(scenario(c.data.extra_payments[0].amount)) }]);
    const { result, rerender } = renderHook(({ body }) => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body }), { initialProps: { body: extra("1") } });
    expect(result.current.status).toBe("loading");
    await tick(300);
    rerender({ body: extra("10") });
    await tick(300);
    rerender({ body: extra("100") });
    await tick(399);
    expect(http.calls).toHaveLength(0);
    await tick(1);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]).toMatchObject({ method: "POST", params: { organization_id: "org-a" }, data: extra("100") });
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: scenario("100") });
  });

  it("mesmo corpo em objeto novo (re-render) não refaz o pedido", async () => {
    http = installHttp([{ match: SCENARIO, reply: () => ok(scenario("a")) }]);
    const { result, rerender } = renderHook(({ body }) => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body }), { initialProps: { body: extra("100") } });
    await tick(400);
    await tick(0);
    rerender({ body: extra("100") });
    await tick(1000);
    expect(http.calls).toHaveLength(1);
    expect(result.current.status).toBe("ready");
  });

  it("valor novo com pedido no ar: o anterior é cancelado (signal abortado) e a resposta dele nunca chega à tela", async () => {
    const first = hold();
    http = installHttp([{ match: SCENARIO, reply: (c) => (c.data.extra_payments[0].amount === "100" ? first.reply() : ok(scenario("200"))) }]);
    const { result, rerender } = renderHook(({ body }) => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body }), { initialProps: { body: extra("100") } });
    await tick(400);
    expect(http.calls).toHaveLength(1);
    rerender({ body: extra("200") });
    expect(http.calls[0].signal.aborted).toBe(true);
    await tick(400);
    await tick(0);
    expect(result.current.data).toEqual(scenario("200"));
    await act(async () => first.release(ok(scenario("100"))));
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: scenario("200") });
  });

  it("mesmo se o transporte ignorar o cancelamento, a resposta do valor anterior nunca chega à tela", async () => {
    const first = hold();
    http = installHttp([{ match: SCENARIO, reply: (c) => (c.data.extra_payments[0].amount === "100" ? first.reply() : ok(scenario("200"))) }], { honorAbort: false });
    const { result, rerender } = renderHook(({ body }) => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body }), { initialProps: { body: extra("100") } });
    await tick(400);
    rerender({ body: extra("200") });
    await act(async () => first.release(ok(scenario("100"))));
    await tick(0);
    expect(result.current).toMatchObject({ status: "loading", data: null, previous: null });
    await tick(400);
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: scenario("200"), previous: null });
  });

  it("'calculando' passa a lento acima de 3 s com o pedido no ar (e não antes)", async () => {
    const slow = hold();
    http = installHttp([{ match: SCENARIO, reply: () => slow.reply() }]);
    const { result } = renderHook(() => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body: extra("100") }));
    await tick(400);
    await tick(2999);
    expect(result.current).toMatchObject({ status: "loading", slow: false });
    await tick(1);
    expect(result.current).toMatchObject({ status: "loading", slow: true });
    await act(async () => slow.release(ok(scenario("ok"))));
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", slow: false });
  });

  it("503 DEBT_SIMULATION_TIMEOUT vira erro do bloco (com o código) e retry refaz na hora, sem esperar o debounce", async () => {
    let n = 0;
    http = installHttp([{ match: SCENARIO, reply: () => { n += 1; return n === 1 ? fail(503, { error: "DEBT_SIMULATION_TIMEOUT", params: { retry_after_seconds: 5 } }) : ok(scenario("ok")); } }]);
    const { result } = renderHook(() => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body: extra("100") }));
    await tick(400);
    await tick(0);
    expect(result.current.status).toBe("error");
    expect(result.current.error).toMatchObject({ status: 503, code: "DEBT_SIMULATION_TIMEOUT" });
    expect(result.current.data).toBeNull();
    act(() => result.current.retry());
    await tick(0);
    expect(http.calls).toHaveLength(2);
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: scenario("ok") });
  });

  it("R-G15: trocar de organização cancela o pedido no ar; a resposta da anterior nunca aparece, nem como 'previous'", async () => {
    const slowA = hold();
    http = installHttp([{ match: SCENARIO, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok(scenario("B"))) }]);
    const { result, rerender } = renderHook(({ org }) => usePayoffScenario({ organizationId: org, debtId: "d-1", body: extra("100") }), { initialProps: { org: "org-a" } });
    await tick(400);
    rerender({ org: "org-b" });
    expect(http.calls[0].signal.aborted).toBe(true);
    expect(result.current).toMatchObject({ status: "loading", data: null, previous: null });
    await act(async () => slowA.release(ok(scenario("A"))));
    await tick(400);
    await tick(0);
    expect(result.current.data).toEqual(scenario("B"));
  });

  it("'previous' guarda o último resultado da mesma dívida enquanto o novo valor calcula", async () => {
    const second = hold();
    http = installHttp([{ match: SCENARIO, reply: (c) => (c.data.extra_payments[0].amount === "100" ? ok(scenario("100")) : second.reply()) }]);
    const { result, rerender } = renderHook(({ body }) => usePayoffScenario({ organizationId: "org-a", debtId: "d-1", body }), { initialProps: { body: extra("100") } });
    await tick(400);
    await tick(0);
    rerender({ body: extra("200") });
    expect(result.current).toMatchObject({ status: "loading", data: null, previous: scenario("100") });
  });

  it("organização nova sem pedido ainda: idle → sem organização, nada é pedido", async () => {
    http = installHttp([{ match: SCENARIO, reply: () => ok(scenario("x")) }]);
    const { result } = renderHook(() => usePayoffScenario({ organizationId: null, debtId: "d-1", body: extra("100") }));
    await tick(1000);
    expect(result.current.status).toBe("idle");
    expect(http.calls).toHaveLength(0);
  });
});

describe("usePrepaymentPreview (E29)", () => {
  const body = (amount) => ({ installment_seq: 13, amount, occurred_on: "2026-12-09", source: { kind: "account", account_id: "acc-1" } });

  it("debounce de 400 ms, caminho E29 e installment_seq no corpo", async () => {
    http = installHttp([{ match: /^\/debts\/d-1\/prepayments\/preview$/, reply: (c) => ok({ options: [], amount: c.data.amount }) }]);
    const { result, rerender } = renderHook(({ b }) => usePrepaymentPreview({ organizationId: "org-a", debtId: "d-1", body: b }), { initialProps: { b: body("5") } });
    await tick(200);
    rerender({ b: body("50") });
    await tick(399);
    expect(http.calls).toHaveLength(0);
    await tick(1);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]).toMatchObject({ method: "POST", params: { organization_id: "org-a" }, data: body("50") });
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: { options: [], amount: "50" } });
  });

  it("R-G15: resposta da organização anterior descartada", async () => {
    const slowA = hold();
    http = installHttp([{ match: /prepayments\/preview$/, reply: (c) => (c.params.organization_id === "org-a" ? slowA.reply() : ok({ tag: "B" })) }]);
    const { result, rerender } = renderHook(({ org }) => usePrepaymentPreview({ organizationId: org, debtId: "d-1", body: body("50") }), { initialProps: { org: "org-a" } });
    await tick(400);
    rerender({ org: "org-b" });
    await tick(400);
    await tick(0);
    await act(async () => slowA.release(ok({ tag: "A" })));
    await tick(0);
    expect(result.current.data).toEqual({ tag: "B" });
  });
});

describe("useSettlePreview (E27)", () => {
  const body = (on) => ({ on, amount: "50000.00", source: { kind: "account", account_id: "acc-1" } });

  it("pede na hora (sem debounce), caminho E27", async () => {
    http = installHttp([{ match: /^\/debts\/d-1\/settle\/preview$/, reply: (c) => ok({ on: c.data.on }) }]);
    const { result } = renderHook(() => useSettlePreview({ organizationId: "org-a", debtId: "d-1", body: body("2026-12-09") }));
    await tick(0);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]).toMatchObject({ method: "POST", params: { organization_id: "org-a" }, data: body("2026-12-09") });
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: { on: "2026-12-09" } });
  });

  it("corpo novo cancela a prévia anterior e só a nova chega", async () => {
    const first = hold();
    http = installHttp([{ match: /settle\/preview$/, reply: (c) => (c.data.on === "2026-12-09" ? first.reply() : ok({ on: c.data.on })) }]);
    const { result, rerender } = renderHook(({ b }) => useSettlePreview({ organizationId: "org-a", debtId: "d-1", body: b }), { initialProps: { b: body("2026-12-09") } });
    await tick(0);
    rerender({ b: body("2026-12-10") });
    expect(http.calls[0].signal.aborted).toBe(true);
    await tick(0);
    await act(async () => first.release(ok({ on: "2026-12-09" })));
    await tick(0);
    expect(result.current.data).toEqual({ on: "2026-12-10" });
  });
});

describe("usePreviewRequest (o motor): pedido que ignora o cancelamento", () => {
  it("a resposta de um corpo superado nunca entra na tela nem em 'previous', mesmo sem o signal ser respeitado", async () => {
    const gates = {};
    const request = (body) => new Promise((resolve) => { gates[body.v] = resolve; }); // ignora o signal de propósito
    const { result, rerender } = renderHook(({ body }) => usePreviewRequest({ kind: "t", organizationId: "org-a", debtId: "d-1", body, request, delay: 0 }), { initialProps: { body: { v: "old" } } });
    await tick(0);
    rerender({ body: { v: "new" } });
    await tick(0);
    await act(async () => gates.old("dado-velho"));
    await tick(0);
    expect(result.current).toMatchObject({ status: "loading", data: null, previous: null });
    await act(async () => gates.new("dado-novo"));
    await tick(0);
    expect(result.current).toMatchObject({ status: "ready", data: "dado-novo", previous: null });
  });
});
