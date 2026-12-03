// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { clearRequestMemory } from "../requestKey.js";
import { installHttp, ok, fail, hold, card } from "./httpDouble.js";

import { useUndoNotice } from "../useUndoNotice.js";
import { useCards } from "../useCards.js";
import { useCardArchive } from "../useCardArchive.js";

let http;
beforeEach(() => clearRequestMemory());
afterEach(() => http?.uninstall());
const principal = card({ id: 1, description: "Principal", last4: "4821" });
const loja = card({ id: 2, description: "Loja", last4: "7710" });
const setup = (routes, reload = [], reloadAlerts = []) => {
  http = installHttp(routes);
  return renderHook(() => { const notices = useUndoNotice(); const a = useCardArchive({ organizationId: "o1", notices, reload, reloadAlerts }); return { notices, a }; });
};
const PATCH = (reply) => ({ method: "PATCH", match: /\/credit-cards\/1$/, reply: reply ?? (() => ok({ ...principal, archived_at: "2026-11-30T12:00:00Z" })) });

describe("useCardArchive (BE-12)", () => {
  it("arquivar: PATCH {archived:true}, aviso 'Principal ••4821 arquivado' e a carteira recarrega", async () => {
    const reload = vi.fn();
    const { result } = setup([PATCH()], [reload]);
    await act(async () => { await result.current.a.archive(principal); });
    expect(http.calls[0]).toMatchObject({ method: "PATCH", path: "/credit-cards/1", data: { archived: true } });
    expect(http.calls[0].params.organization_id).toBe("o1");
    expect(result.current.notices.notice.text).toBe("Principal ••4821 arquivado");
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("Desfazer de arquivar = desarquivar (PATCH {archived:false}) e recarrega de novo", async () => {
    const reload = vi.fn();
    const { result } = setup([PATCH()], [reload]);
    await act(async () => { await result.current.a.archive(principal); });
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls[1].data).toEqual({ archived: false });
    expect(reload).toHaveBeenCalledTimes(2);
    expect(result.current.notices.notice).toBeNull();
  });
  it("desarquivar: aviso 'Principal de volta à carteira' e Desfazer = arquivar de novo", async () => {
    const { result } = setup([PATCH(() => ok({ ...principal, archived_at: null }))]);
    await act(async () => { await result.current.a.unarchive(principal); });
    expect(http.calls[0].data).toEqual({ archived: false });
    expect(result.current.notices.notice.text).toBe("Principal de volta à carteira");
    await act(async () => { await result.current.notices.undo(); });
    expect(http.calls[1].data).toEqual({ archived: true });
  });
  it.each([["archive", "Não foi possível arquivar o cartão."], ["unarchive", "Não foi possível desarquivar o cartão."]])("%s com erro: mensagem da §6, sem aviso e sem recarregar", async (name, message) => {
    const reload = vi.fn();
    const { result } = setup([PATCH(() => fail(500))], [reload]);
    await act(async () => { await result.current.a[name](principal); });
    expect(result.current.a.error).toBe(message);
    expect(result.current.notices.notice).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
  it("Desfazer que falha: 'Não foi possível salvar' sem Desfazer e nenhuma recarga", async () => {
    const reload = vi.fn();
    let n = 0;
    const { result } = setup([PATCH(() => (++n === 1 ? ok({ ...principal }) : fail(500)))], [reload]);
    await act(async () => { await result.current.a.archive(principal); });
    reload.mockClear();
    await act(async () => { await result.current.notices.undo(); });
    expect(result.current.notices.notice).toMatchObject({ text: "Não foi possível salvar", undo: null });
    expect(reload).not.toHaveBeenCalled();
  });
  it("recarrega a carteira de verdade: o cartão arquivado sai da lista (useCards) e os avisos recarregam", async () => {
    let archived = false;
    http = installHttp([
      { method: "GET", match: /^\/credit-cards$/, reply: () => ok(archived ? [loja] : [principal, loja]) },
      { method: "PATCH", match: /\/credit-cards\/1$/, reply: () => { archived = true; return ok({ ...principal, archived_at: "x" }); } },
    ]);
    const alerts = vi.fn();
    const { result } = renderHook(() => {
      const notices = useUndoNotice();
      const cards = useCards({ organizationId: "o1" });
      const a = useCardArchive({ organizationId: "o1", notices, reload: [cards.reload], reloadAlerts: [alerts] });
      return { cards, a };
    });
    await waitFor(() => expect(result.current.cards.active.map((c) => c.id)).toEqual([1, 2]));
    await act(async () => { await result.current.a.archive(principal); });
    await waitFor(() => expect(result.current.cards.active.map((c) => c.id)).toEqual([2]));
    expect(alerts).toHaveBeenCalledTimes(1);
  });
  it("o aviso anterior sai na próxima ação, antes da resposta", async () => {
    const gate = hold();
    const { result } = setup([PATCH(() => gate.reply())]);
    act(() => result.current.notices.notify({ id: "velho", text: "x", undo: null }));
    let p;
    act(() => { p = result.current.a.archive(principal); });
    expect(result.current.notices.notice).toBeNull();
    await act(async () => { gate.release(ok({})); await p; });
  });
  it("dois cliques em arquivar no mesmo tique mandam um só PATCH", async () => {
    const gate = hold();
    const { result } = setup([PATCH(() => gate.reply())]);
    let p;
    act(() => { p = result.current.a.archive(principal); });
    await act(async () => { await result.current.a.archive(principal); });
    await act(async () => { gate.release(ok({})); await p; });
    expect(http.count(/credit-cards\/1$/)).toBe(1);
  });
  describe("excluir: contagens antes, só o DELETE, sem Desfazer", () => {
    it("loadCounts lê /counts; a falha vira counts null (a frase sai sem números), não erro de tela", async () => {
      const { result } = setup([{ match: /\/credit-cards\/1\/counts$/, reply: () => ok({ invoices_count: 14, purchases_count: 212 }) }]);
      let out;
      await act(async () => { out = await result.current.a.loadCounts(principal); });
      expect(out).toEqual({ ok: true, counts: { invoices_count: 14, purchases_count: 212 } });
      http.uninstall();
      http = installHttp([{ match: /counts$/, reply: () => fail(500) }]);
      await act(async () => { out = await result.current.a.loadCounts(principal); });
      expect(out).toMatchObject({ ok: false, counts: null });
    });
    it("remove: só o DELETE (não pede contagem, não arquiva), sem aviso de Desfazer, recarrega a carteira e os avisos", async () => {
      const reload = vi.fn(); const alerts = vi.fn();
      const { result } = setup([{ method: "DELETE", match: /\/credit-cards\/1$/, reply: () => ok(null) }], [reload], [alerts]);
      await act(async () => { await result.current.a.remove(principal); });
      expect(http.calls).toHaveLength(1);
      expect(http.calls[0]).toMatchObject({ method: "DELETE", path: "/credit-cards/1" });
      expect(result.current.notices.notice).toBeNull();
      expect(reload).toHaveBeenCalledTimes(1);
      expect(alerts).toHaveBeenCalledTimes(1);
    });
    it("remove com erro: 'Não foi possível excluir o cartão.' e a tela não muda", async () => {
      const reload = vi.fn();
      const { result } = setup([{ method: "DELETE", match: /\/credit-cards\/1$/, reply: () => fail(500) }], [reload]);
      await act(async () => { await result.current.a.remove(principal); });
      expect(result.current.a.error).toBe("Não foi possível excluir o cartão.");
      expect(reload).not.toHaveBeenCalled();
    });
  });
});
