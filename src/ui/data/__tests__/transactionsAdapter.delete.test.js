import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../../../api/client";
import { deleteTransactionForUi } from "../transactionsAdapter.js";

vi.mock("../../../api/client", () => ({ default: { delete: vi.fn() } }));
beforeEach(() => apiClient.delete.mockReset());

describe("deleteTransactionForUi (BE-13: DELETE é 200 com corpo, não 204)", () => {
  it("entrega o item da lixeira ao chamador, para ele não achar que só uma linha saiu", async () => {
    apiClient.delete.mockResolvedValueOnce({ status: 200, data: { trash_id: "t-1", transaction_ids: [7, 8, 9] } });
    expect(await deleteTransactionForUi(7, "org-1")).toEqual({ trashId: "t-1", transactionIds: [7, 8, 9] });
  });
  it("o 204 de um backend antigo continua valendo: resolve sem erro, só a linha pedida", async () => {
    apiClient.delete.mockResolvedValueOnce({ status: 204, data: "" });
    expect(await deleteTransactionForUi(7, "org-1")).toEqual({ trashId: null, transactionIds: [7] });
  });
});
