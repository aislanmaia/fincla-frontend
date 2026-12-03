// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail } from "./httpDouble.js";

import { useUndoNotice } from "../useUndoNotice.js";
import { useUpdateCardTransaction } from "../useUpdateCardTransaction.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const setup = (routes, reload = []) => {
  http = installHttp(routes);
  return renderHook(() => { const notices = useUndoNotice(); const t = useUpdateCardTransaction({ organizationId: "o1", notices, reload }); return { notices, t }; });
};
const PUT = { method: "PUT", match: /\/transactions\/12$/, reply: () => ok({ id: 12, description: "Mercado", value: 10, date: "2026-11-03T00:00:00" }) };
const cash = { id: 12, date: "2026-11-03T00:00:00", description: "Mercado" };
const installment = { id: 12, date: "2026-12-07T00:00:00", description: "Notebook", installment_info: [{ installment_number: 3, total_installments: 10, due_date: "2026-12-07", amount: 10, purchase_date: "2026-09-15" }] };

describe("useUpdateCardTransaction", () => {
  it("salva descrição e categoria com PUT, sem aviso de Desfazer, e recarrega só o pedido", async () => {
    const reload = vi.fn();
    const { result } = setup([PUT], [reload]);
    await act(async () => { await result.current.t.save({ transaction: cash, description: "  Mercado ", tagIds: ["t1"] }); });
    expect(http.calls[0].data).toEqual({ date: "2026-11-03T00:00:00", description: "Mercado", tag_ids: ["t1"] });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.notices.notice).toBeNull();
  });
  it("parcela: manda a data da COMPRA (installment_info[0].purchase_date), nunca o vencimento da parcela (deslocaria o cronograma)", async () => {
    const { result } = setup([PUT]);
    await act(async () => { await result.current.t.save({ transaction: installment, description: "Notebook novo" }); });
    expect(http.calls[0].data.date).toBe("2026-09-15T12:00:00");
  });
  it("parcela sem purchase_date na resposta: a data original da transação", async () => {
    const { result } = setup([PUT]);
    const old = { ...installment, installment_info: [{ ...installment.installment_info[0], purchase_date: undefined }] };
    await act(async () => { await result.current.t.save({ transaction: old, description: "x" }); });
    expect(http.calls[0].data.date).toBe("2026-12-07T00:00:00");
  });
  it("descrição vazia: 'Escreva uma descrição.' e nenhum pedido", async () => {
    const reload = vi.fn();
    const { result } = setup([PUT], [reload]);
    let out;
    await act(async () => { out = await result.current.t.save({ transaction: cash, description: "   " }); });
    expect(out.message).toBe("Escreva uma descrição.");
    expect(http.calls).toHaveLength(0);
  });
  it("erro: 'Não foi possível salvar a compra.' e nada recarrega", async () => {
    const reload = vi.fn();
    const { result } = setup([{ ...PUT, reply: () => fail(500) }], [reload]);
    await act(async () => { await result.current.t.save({ transaction: cash, description: "Ok" }); });
    expect(result.current.t.error).toBe("Não foi possível salvar a compra.");
    expect(reload).not.toHaveBeenCalled();
  });
  it("o aviso anterior sai na próxima ação (salvar)", async () => {
    const { result } = setup([PUT]);
    act(() => result.current.notices.notify({ id: "a", text: "Aviso dispensado", undo: null }));
    expect(result.current.notices.notice).not.toBeNull();
    await act(async () => { await result.current.t.save({ transaction: cash, description: "Ok" }); });
    expect(result.current.notices.notice).toBeNull();
  });
  it("editar em fatura paga segue 409 no servidor: a mensagem é a do §6 e nada recarrega", async () => {
    const reload = vi.fn();
    const { result } = setup([{ ...PUT, reply: () => ({ status: 409, data: { detail: { code: "conflict", message: "Reabra a fatura paga antes de alterar seus lançamentos." } } }) }], [reload]);
    await act(async () => { await result.current.t.save({ transaction: cash, description: "Ok" }); });
    expect(result.current.t.error).toBe("Não foi possível salvar a compra.");
    expect(reload).not.toHaveBeenCalled();
  });
});
