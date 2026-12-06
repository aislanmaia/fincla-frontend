// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listConnectorWrites: vi.fn(), undoConnectorWrite: vi.fn(), undoAllConnectorWrites: vi.fn() }));
vi.mock("../../../../api/connector", () => api);

import { CONFLICT_MESSAGE, WritesPanel } from "../WritesPanel.jsx";

const w = (id, over = {}) => ({ call_id: id, tool: "create_transaction", summary: `Criou despesa ${id}`, organization_id: "o1", created_at: "2026-12-06T13:00:00", undone_at: null, undoable: true, ...over });
const httpError = (status) => Object.assign(new Error("x"), { response: { status, data: {} }, isAxiosError: true });
const onNotify = vi.fn();
const mount = async (props = {}) => {
  const view = render(<WritesPanel grantId="g1" appName="Claude" onNotify={onNotify} {...props} />);
  await waitFor(() => expect(screen.queryByText("Carregando…")).toBeNull());
  return view;
};

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); onNotify.mockReset(); });
afterEach(cleanup);

describe("list and pagination", () => {
  it("renders items and loads more with the cursor", async () => {
    api.listConnectorWrites.mockResolvedValueOnce({ items: [w(3), w(2)], next_cursor: "c1" }).mockResolvedValueOnce({ items: [w(1)], next_cursor: null });
    await mount();
    expect(screen.getByText("Criou despesa 3")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Carregar mais" })); });
    expect(api.listConnectorWrites).toHaveBeenLastCalledWith("g1", { limit: 50, cursor: "c1" });
    expect(await screen.findByText("Criou despesa 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Carregar mais" })).toBeNull();
  });

  it("empty and error states", async () => {
    api.listConnectorWrites.mockResolvedValueOnce({ items: [], next_cursor: null });
    const first = await mount();
    expect(screen.getByText("Este app ainda não alterou nada.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desfazer tudo desta conexão" })).toBeNull();
    first.unmount();
    api.listConnectorWrites.mockRejectedValueOnce(new Error("down"));
    render(<WritesPanel grantId="g1" appName="Claude" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    api.listConnectorWrites.mockResolvedValueOnce({ items: [w(1)], next_cursor: null });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" })); });
    expect(await screen.findByText("Criou despesa 1")).toBeInTheDocument();
  });
});

describe("undo one", () => {
  it("ok: marks as undone and toasts", async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(1)], next_cursor: null });
    api.undoConnectorWrite.mockResolvedValue({ call_id: 1, undone: true, already_undone: false });
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Desfazer: Criou despesa 1" })); });
    expect(api.undoConnectorWrite).toHaveBeenCalledWith(1);
    expect(onNotify).toHaveBeenCalledWith("Alteração desfeita.");
    expect(within(screen.getByTestId("write-1")).getByText(/desfeita/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desfazer: Criou despesa 1" })).toBeNull();
  });

  it("conflict (409): shows the message and keeps the button usable", async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(1)], next_cursor: null });
    api.undoConnectorWrite.mockRejectedValue(httpError(409));
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Desfazer: Criou despesa 1" })); });
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desfazer: Criou despesa 1" })).toBeEnabled();
  });

  it("not undoable: disabled with a reason; a 422 on click disables it too", async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(2, { undoable: false, summary: "sem confirmação" }), w(1)], next_cursor: null });
    api.undoConnectorWrite.mockRejectedValue(httpError(422));
    await mount();
    const dead = screen.getByRole("button", { name: "Desfazer: sem confirmação" });
    expect(dead).toBeDisabled();
    expect(within(screen.getByTestId("write-2")).getByText(/Não há como desfazer/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Desfazer: Criou despesa 1" })); });
    expect(screen.getByRole("button", { name: "Desfazer: Criou despesa 1" })).toBeDisabled();
    expect(within(screen.getByTestId("write-1")).getByText(/Não há como desfazer/)).toBeInTheDocument();
  });

  it("already undone items show no button", async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(1, { undone_at: "2026-12-06T14:00:00", undoable: false })], next_cursor: null });
    await mount();
    expect(screen.queryByRole("button", { name: /Desfazer:/ })).toBeNull();
    expect(screen.getByText(/desfeita/)).toBeInTheDocument();
  });
});

describe("undo all", () => {
  const open = async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(1)], next_cursor: null });
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer tudo desta conexão" }));
    return screen.getByRole("dialog", { name: "Desfazer tudo desta conexão" });
  };

  it("asks first and does nothing on cancel", async () => {
    const dialog = await open();
    expect(dialog).toHaveTextContent(/reverte todas as alterações que este app fez/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.undoAllConnectorWrites).not.toHaveBeenCalled();
  });

  it("loops while has_more, passing next_before_call_id, shows progress and the final summary", async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    api.undoAllConnectorWrites
      .mockResolvedValueOnce({ undone: 50, conflicts: 0, not_undoable: 0, failed: 0, remaining: 70, has_more: true, next_before_call_id: 900 })
      .mockImplementationOnce(async () => { await gate; return { undone: 48, conflicts: 2, not_undoable: 0, failed: 0, remaining: 20, has_more: true, next_before_call_id: 800 }; })
      .mockResolvedValueOnce({ undone: 20, conflicts: 0, not_undoable: 1, failed: 0, remaining: 0, has_more: false, next_before_call_id: null });
    const dialog = await open();
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Desfazer tudo" })); });
    expect(await screen.findByText("Desfazendo… 50 de 120")).toBeInTheDocument();
    expect(api.undoAllConnectorWrites).toHaveBeenNthCalledWith(1, "g1", undefined);
    expect(api.undoAllConnectorWrites).toHaveBeenNthCalledWith(2, "g1", { before_call_id: 900 });
    await act(async () => { release(); });
    await waitFor(() => expect(screen.getByText(/118 desfeitas/)).toBeInTheDocument());
    expect(api.undoAllConnectorWrites).toHaveBeenNthCalledWith(3, "g1", { before_call_id: 800 });
    expect(screen.getByText(/2 com registro alterado depois/)).toBeInTheDocument();
    expect(screen.getByText(/1 sem como desfazer/)).toBeInTheDocument();
    // the list was reloaded at the end
    expect(api.listConnectorWrites.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("a failure mid-way keeps the partial summary and offers retry", async () => {
    api.undoAllConnectorWrites
      .mockResolvedValueOnce({ undone: 50, conflicts: 0, not_undoable: 0, failed: 0, remaining: 10, has_more: true, next_before_call_id: 900 })
      .mockRejectedValueOnce(new Error("boom"));
    const dialog = await open();
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Desfazer tudo" })); });
    expect(await screen.findByText(/Parou no meio/)).toBeInTheDocument();
    expect(screen.getByText(/50 desfeitas/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("works under React.StrictMode (double mount in dev): progress and summary appear", async () => {
    api.listConnectorWrites.mockResolvedValue({ items: [w(1)], next_cursor: null });
    api.undoAllConnectorWrites
      .mockResolvedValueOnce({ undone: 50, conflicts: 0, not_undoable: 0, failed: 0, remaining: 5, has_more: true, next_before_call_id: 9 })
      .mockResolvedValueOnce({ undone: 5, conflicts: 0, not_undoable: 0, failed: 0, remaining: 0, has_more: false, next_before_call_id: null });
    const onChanged = vi.fn();
    render(<React.StrictMode><WritesPanel grantId="g1" appName="Claude" onChanged={onChanged} /></React.StrictMode>);
    await screen.findByText("Criou despesa 1");
    fireEvent.click(screen.getByRole("button", { name: "Desfazer tudo desta conexão" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Desfazer tudo" })); });
    await waitFor(() => expect(screen.getByText(/55 desfeitas/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });
});
