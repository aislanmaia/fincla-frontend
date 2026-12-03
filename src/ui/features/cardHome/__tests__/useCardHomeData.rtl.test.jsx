// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

import { clearRequestMemory } from "../../cards/model/hooks/requestKey.js";
import { hold, installHttp, ok } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { useCardHomeData } from "../useCardHomeData.js";
import { TODAY, loja, massRoutes, principal } from "./homeMass.js";

let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(TODAY); });
afterEach(() => { cleanup(); http?.uninstall(); vi.useRealTimers(); });

const run = (props = {}) => renderHook((p) => useCardHomeData({ organizationId: "org-1", today: "2026-11-27", urlCard: null, ...p }), { initialProps: props });

describe("useCardHomeData (agregador da tela inicial)", () => {
  it("gabarito: R$ 3.119,19 até 07/12 em 3 faturas; comprometido R$ 5.855,92 até jul/27", async () => {
    http = installHttp(massRoutes());
    const { result } = run();
    await waitFor(() => expect(result.current.payState).toBe("ready"));
    expect(result.current.payable.totalText).toBe("R$ 3.119,19");
    expect(result.current.payable.label).toBe("A pagar até 07/12 · 3 faturas");
    expect(result.current.committed.text).toBe("R$ 5.855,92 até jul/27");
    expect(result.current.next.text).toContain("02/12");
  });

  it("a carteira nasce com o cartão mais urgente na frente (vencida primeiro) e respeita ?card=", async () => {
    http = installHttp(massRoutes());
    const a = run();
    await waitFor(() => expect(a.result.current.ordered.length).toBe(3));
    expect(a.result.current.ordered[0].card.id).toBe(loja.id);
    a.unmount();
    clearRequestMemory();
    const b = run({ urlCard: "p1" });
    await waitFor(() => expect(b.result.current.ordered.length).toBe(3));
    expect(b.result.current.ordered[0].card.id).toBe(principal.id);
  });

  it("uma fatura que não carregou: o total não existe (nunca soma parcial) e o cartão é nomeado", async () => {
    http = installHttp(massRoutes({ cur2: { status: 500, data: {} } }));
    const { result } = run();
    await waitFor(() => expect(result.current.payState).toBe("error"));
    expect(result.current.payable).toBeNull();
    expect(result.current.failedNames).toEqual(["Loja"]);
  });

  it("nenhum cartão ativo: pronto e vazio, sem 'A pagar'", async () => {
    http = installHttp(massRoutes({ cards: ok([]) }));
    const { result } = run();
    await waitFor(() => expect(result.current.cardsRes.status).toBe("ready"));
    expect(result.current.active).toEqual([]);
    expect(result.current.payable).toBeNull();
  });

  it("resposta de outra organização que chega depois da troca é descartada", async () => {
    const slow = hold();
    http = installHttp([{ match: /\/credit-cards$/, reply: (c) => (c.params.organization_id === "org-1" ? slow.reply() : ok([loja])) }, ...massRoutes()]);
    const { result, rerender } = run();
    rerender({ organizationId: "org-2" });
    await waitFor(() => expect(result.current.active.map((c) => c.id)).toEqual([loja.id]));
    slow.release(ok([principal, loja]));
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.active.map((c) => c.id)).toEqual([loja.id]);
  });
});
