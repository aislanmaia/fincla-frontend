// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, money, card, invoiceWire } from "./httpDouble.js";

import { useUpdateCardTransaction } from "../useUpdateCardTransaction.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const setup = (routes, reload = []) => {
  http = installHttp(routes);
  return renderHook(() => useUpdateCardTransaction({ organizationId: "o1", reload }));
};

describe("useUpdateCardTransaction", () => {
  it("salva descrição e categoria com PUT, sem aviso de Desfazer, e recarrega só o pedido", async () => {
    const reload = vi.fn();
    const { result } = setup([{ method: "PUT", match: /\/transactions\/12$/, reply: () => ok({ id: 12, description: "Mercado", value: 10, date: "2026-11-03T00:00:00" }) }], [reload]);
    await act(async () => { await result.current.save({ id: 12, description: "  Mercado ", tagIds: ["t1"], date: "2026-11-03T00:00:00" }); });
    expect(http.calls[0].data).toEqual({ date: "2026-11-03T00:00:00", description: "Mercado", tag_ids: ["t1"] });
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("descrição vazia: 'Escreva uma descrição.' e nenhum pedido", async () => {
    const reload = vi.fn();
    const { result } = setup([{ match: /transactions/, reply: () => ok({}) }], [reload]);
    let out;
    await act(async () => { out = await result.current.save({ id: 12, description: "   ", date: "2026-11-03T00:00:00" }); });
    expect(out.message).toBe("Escreva uma descrição.");
    expect(http.calls).toHaveLength(0);
  });
  it("erro: 'Não foi possível salvar a compra.' e nada recarrega", async () => {
    const reload = vi.fn();
    const { result } = setup([{ match: /transactions/, reply: () => fail(500) }], [reload]);
    await act(async () => { await result.current.save({ id: 12, description: "Ok", date: "2026-11-03T00:00:00" }); });
    expect(result.current.error).toBe("Não foi possível salvar a compra.");
    expect(reload).not.toHaveBeenCalled();
  });
});
