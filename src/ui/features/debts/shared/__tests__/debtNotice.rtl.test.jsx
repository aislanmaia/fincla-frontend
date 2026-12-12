// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replayUndo = vi.fn();
let keyN = 0;
const notifyDebtChanged = vi.fn();
vi.mock("../../model/hooks/debtInvalidation.js", () => ({ notifyDebtChanged: (...a) => notifyDebtChanged(...a) }));
vi.mock("../../../../../api/debts", () => ({ replayUndo: (...a) => replayUndo(...a), newUndoKey: () => `undo-key-${(keyN += 1)}-00000000` }));

import { act as rtlAct, renderHook } from "@testing-library/react";
import { clearDebtNotice, showDebtNotice, useClearDebtNoticeOnOrganizationChange } from "../debtNotice.jsx";

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const BE_UNDO = { method: "POST", path: "/v1/debts/adoption-candidates/undismiss", body: { series_ids: ["s-1"] } };

function fakeRouter(initialPath) {
  const listeners = new Set();
  const router = {
    state: { location: { pathname: initialPath } },
    subscribe: (_event, cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    navigate: (path) => { router.state = { location: { pathname: path } }; listeners.forEach((cb) => cb()); },
  };
  return router;
}

beforeEach(() => { notifyDebtChanged.mockReset(); replayUndo.mockReset(); replayUndo.mockResolvedValue({}); keyN = 0; });
afterEach(async () => { clearDebtNotice(); await flush(); cleanup(); });

describe("debtNotice (aviso pós-gravação com Desfazer)", () => {
  it("mostra o texto e o Desfazer, fora da árvore da tela (sobrevive a ela desmontar)", async () => {
    const { unmount } = render(<div>tela</div>);
    showDebtNotice({ id: "n1", text: "Dívida criada.", undo: { run: vi.fn() } });
    await flush();
    expect(screen.getByText("Dívida criada.")).toBeInTheDocument();
    unmount();
    expect(screen.getByText("Dívida criada.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Desfazer/ })).toBeInTheDocument();
  });

  it("sobrevive à troca de rota /debts/{id} → /debts e sai quando a rota vai para fora de arrivePath", async () => {
    const router = fakeRouter("/debts/d-1");
    showDebtNotice({ id: "n2", text: "Quitada.", undo: { run: vi.fn() }, router, arrivePath: "/debts/d-1" });
    await flush();
    expect(screen.getByText("Quitada.")).toBeInTheDocument();
    router.navigate("/debts/d-1");
    await flush();
    expect(screen.getByText("Quitada.")).toBeInTheDocument();
    // a página da dívida sai e a lista entra: o aviso continua enquanto a rota é a de chegada...
    const arrive = fakeRouter("/debts/d-1");
    showDebtNotice({ id: "n3", text: "Excluída.", undo: { run: vi.fn() }, router: arrive, arrivePath: "/debts" });
    arrive.navigate("/debts");
    await flush();
    expect(screen.getByText("Excluída.")).toBeInTheDocument();
    // ...e some na próxima ação (rota diferente da de chegada).
    arrive.navigate("/cards");
    await flush();
    expect(screen.queryByText("Excluída.")).toBeNull();
  });

  it("Desfazer com { run } roda o run, tira o aviso e chama onUndone", async () => {
    const run = vi.fn().mockResolvedValue({});
    const onUndone = vi.fn();
    showDebtNotice({ id: "n4", text: "Arquivada.", undo: { run }, onUndone });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(onUndone).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Arquivada.")).toBeNull();
  });

  it("com o undo cru do BE: replayUndo leva a chave criada UMA vez, a mesma em toque duplo", async () => {
    showDebtNotice({ id: "n5", text: "Dispensada.", undo: BE_UNDO, organizationId: "org-1" });
    await flush();
    const button = screen.getByRole("button", { name: /Desfazer/ });
    fireEvent.click(button);
    fireEvent.click(button);
    await flush();
    expect(keyN).toBe(1);
    const keys = replayUndo.mock.calls.map((c) => c[2].idempotencyKey);
    expect(keys.length).toBeGreaterThanOrEqual(1);
    expect(new Set(keys)).toEqual(new Set(["undo-key-1-00000000"]));
    for (const call of replayUndo.mock.calls) expect(call.slice(0, 2)).toEqual(["org-1", BE_UNDO]);
  });

  it("falha ao desfazer troca o aviso pela mensagem de erro, sem Desfazer", async () => {
    replayUndo.mockRejectedValueOnce(new Error("boom"));
    showDebtNotice({ id: "n6", text: "Dispensada.", undo: BE_UNDO, organizationId: "org-1" });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    expect(screen.queryByText("Dispensada.")).toBeNull();
    expect(screen.queryByRole("button", { name: /Desfazer/ })).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("sem undo: só o texto, sem botão; um aviso novo substitui o anterior", async () => {
    showDebtNotice({ id: "n7", text: "Primeiro." });
    await flush();
    expect(screen.queryByRole("button", { name: /Desfazer/ })).toBeNull();
    showDebtNotice({ id: "n8", text: "Segundo." });
    await flush();
    expect(screen.queryByText("Primeiro.")).toBeNull();
    expect(screen.getByText("Segundo.")).toBeInTheDocument();
  });

  it("dataSpec vai para data-spec na caixa do aviso (a que tem role=status)", async () => {
    showDebtNotice({ id: "n9", text: "Dívida criada.", undo: { run: vi.fn() }, dataSpec: "CR10" });
    await flush();
    expect(screen.getByRole("status")).toHaveAttribute("data-spec", "CR10");
    showDebtNotice({ id: "n10", text: "Sem spec." });
    await flush();
    expect(screen.getByRole("status")).not.toHaveAttribute("data-spec");
  });

  it("depois de um Desfazer que deu certo, avisa as leituras da organização (e da dívida, se informada)", async () => {
    showDebtNotice({ id: "n11", text: "Arquivada.", undo: BE_UNDO, organizationId: "org-1", debtId: "d-9" });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    expect(notifyDebtChanged).toHaveBeenCalledTimes(1);
    expect(notifyDebtChanged).toHaveBeenCalledWith("org-1", "d-9");
  });

  it("não avisa se o Desfazer falhou, nem sem organizationId", async () => {
    replayUndo.mockRejectedValueOnce(new Error("boom"));
    showDebtNotice({ id: "n12", text: "x", undo: BE_UNDO, organizationId: "org-1" });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    showDebtNotice({ id: "n13", text: "y", undo: { run: vi.fn().mockResolvedValue({}) } });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    expect(notifyDebtChanged).not.toHaveBeenCalled();
  });

  it("um aviso nunca atravessa a troca de organização: some e o Desfazer não é reenviado (R-G15)", async () => {
    const { rerender } = renderHook(({ org }) => useClearDebtNoticeOnOrganizationChange(org), { initialProps: { org: "org-a" } });
    showDebtNotice({ id: "o1", text: "Arquivada.", undo: BE_UNDO, organizationId: "org-a" });
    await flush();
    expect(screen.getByText("Arquivada.")).toBeInTheDocument();
    rerender({ org: "org-a" });
    await flush();
    expect(screen.getByText("Arquivada.")).toBeInTheDocument();
    rerender({ org: "org-b" });
    await flush();
    expect(screen.queryByText("Arquivada.")).toBeNull();
    expect(screen.queryByRole("button", { name: /Desfazer/ })).toBeNull();
    expect(replayUndo).not.toHaveBeenCalled();
  });

  it("depois de um Desfazer que falhou, o aviso de erro também sai na próxima navegação", async () => {
    replayUndo.mockRejectedValueOnce(new Error("boom"));
    const router = fakeRouter("/debts/d-1");
    showDebtNotice({ id: "f1", text: "Excluída.", undo: BE_UNDO, organizationId: "org-1", router, arrivePath: "/debts" });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    await flush();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText("Excluída.")).toBeNull();
    router.navigate("/debts");
    await flush();
    expect(screen.getByRole("status")).toBeInTheDocument();
    router.navigate("/cards");
    await flush();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
