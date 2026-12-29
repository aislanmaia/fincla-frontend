import { describe, it, expect } from "vitest";
import { createUndoState, undoReducer, moveNoticeText, paidNoticeText, deleteNoticeText, UNDO_NOTICE_TTL_MS } from "../undo.js";

const notice = (id, undo = { type: "unmark-paid" }) => ({ type: "notify", notice: { id, text: `n${id}`, undo } });

describe("aviso Desfazer (cronômetro de 10 s; antes N38 sem cronômetro)", () => {
  it("starts empty; a notice stays", () => {
    const s = undoReducer(createUndoState(), notice(1));
    expect(s.notice).toMatchObject({ id: 1, text: "n1", undo: { type: "unmark-paid" } });
  });
  it("the generic time events change nothing; only `expired` with the SAME id removes it", () => {
    let s = undoReducer(createUndoState(), notice(1));
    for (const type of ["tick", "timeout", "timer-expired", "idle"]) s = undoReducer(s, { type, elapsedMs: 3_600_000 });
    expect(s.notice?.id).toBe(1);
    expect(undoReducer(s, { type: "expired", id: 99 })).toBe(s);
    expect(undoReducer(s, { type: "expired", id: 1 }).notice).toBeNull();
  });
  it("the timer is 10 seconds", () => { expect(UNDO_NOTICE_TTL_MS).toBe(10000); });
  it("leaves on the next action: another mutation, another flow, a route change", () => {
    const s = undoReducer(createUndoState(), notice(1));
    for (const type of ["mutation-started", "flow-opened", "route-changed"]) expect(undoReducer(s, { type }).notice).toBeNull();
  });
  it("another notice replaces it (the older Desfazer is gone)", () => {
    const s = undoReducer(undoReducer(createUndoState(), notice(1)), notice(2, { type: "move-back" }));
    expect(s.notice).toMatchObject({ id: 2, undo: { type: "move-back" } });
  });
  it("clicking Desfazer closes the notice; a failed undo leaves a notice with no Desfazer", () => {
    const s = undoReducer(createUndoState(), notice(1));
    expect(undoReducer(s, { type: "undo-clicked" }).notice).toBeNull();
    const failed = undoReducer(undoReducer(s, { type: "undo-clicked" }), { type: "notify", notice: { id: 3, text: "Não foi possível desfazer.", undo: null } });
    expect(failed.notice).toMatchObject({ id: 3, undo: null });
  });
  it("a notice without Desfazer (error) leaves the same way", () => {
    const s = undoReducer(createUndoState(), notice(4, null));
    expect(undoReducer(s, { type: "route-changed" }).notice).toBeNull();
  });
  it("unknown events change nothing", () => {
    const s = undoReducer(createUndoState(), notice(1));
    expect(undoReducer(s, { type: "whatever" })).toBe(s);
  });
  it("texts (TO.01)", () => {
    expect(moveNoticeText({ count: 1, n: 3, purchase: "Notebook", month: 12 })).toBe("Parcela 3 do Notebook movida para dezembro");
    expect(moveNoticeText({ count: 4, month: 12 })).toBe("4 parcelas movidas para dezembro");
    expect(paidNoticeText({ month: 11, cardName: "Loja" })).toBe("Fatura de novembro do Loja marcada como paga");
    expect(deleteNoticeText({ count: 1, installment: true })).toBe("Compra parcelada excluída");
    expect(deleteNoticeText({ count: 1 })).toBe("Lançamento excluído");
    expect(deleteNoticeText({ count: 3 })).toBe("3 lançamentos excluídos");
  });
});
