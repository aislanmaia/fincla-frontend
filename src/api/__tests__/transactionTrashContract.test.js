/**
 * O contrato da lixeira de lançamentos (BE-13), preso ao exemplo do backend.
 *
 * `transaction_trash.example.json` é cópia byte a byte de `fincla-api/docs/contracts/transaction_trash.example.json`.
 * O `DELETE` era 204 sem corpo e agora é 200 com `{trash_id, transaction_ids}`; o Desfazer restaura com o id que ele devolveu.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import exemplo from "../__fixtures__/transaction_trash.example.json";
import { deleteTransaction, deleteTransactions, restoreTrash } from "../transactions";

vi.mock("../client", () => ({ default: { delete: vi.fn(), post: vi.fn() } }));
beforeEach(() => { apiClient.delete.mockReset(); apiClient.post.mockReset(); });

const ORG = { params: { organization_id: "org-1" } };
const TRASHED = { trashId: exemplo.delete_response.trash_id, transactionIds: exemplo.delete_response.transaction_ids };

describe("DELETE /transactions/{id} devolve o item da lixeira", () => {
  it("lê {trash_id, transaction_ids} do corpo 200 e entrega em camelCase", async () => {
    apiClient.delete.mockResolvedValueOnce({ status: 200, data: exemplo.delete_response });
    const r = await deleteTransaction(4501, "org-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/transactions/4501", ORG);
    expect(r).toEqual(TRASHED);
  });
  it("corpo ausente (backend antigo, 204): sem id de lixeira — nunca inventa um — e só a linha pedida", async () => {
    apiClient.delete.mockResolvedValueOnce({ status: 204, data: "" });
    expect(await deleteTransaction(4501, "org-1")).toEqual({ trashId: null, transactionIds: [4501] });
  });
  it("404 e o 422 do aporte de meta sobem como erro, com o corpo que a tela lê", async () => {
    const goal = { response: { status: 422, data: { detail: { message: "Este lançamento é o aporte de uma meta. Desfaça o aporte na meta antes de excluí-lo." } } } };
    apiClient.delete.mockRejectedValueOnce(goal);
    await expect(deleteTransaction(4501, "org-1")).rejects.toBe(goal);
  });
});

describe("excluir vários: um DELETE por compra", () => {
  it("parcela leva a compra inteira: ids já cobertos pela resposta anterior não fazem 2º pedido", async () => {
    apiClient.delete
      .mockResolvedValueOnce({ status: 200, data: exemplo.delete_response })
      .mockResolvedValueOnce({ status: 200, data: { trash_id: "outro", transaction_ids: [9] } });
    const r = await deleteTransactions([4501, 4502, 4503, 9], "org-1");
    expect(apiClient.delete.mock.calls.map((c) => c[0])).toEqual(["/transactions/4501", "/transactions/9"]);
    expect(r).toEqual([TRASHED, { trashId: "outro", transactionIds: [9] }]);
  });
  it("falha no meio: para, e o erro carrega o que já foi para a lixeira (o Desfazer cobre essas)", async () => {
    const boom = { response: { status: 500, data: {} } };
    apiClient.delete.mockResolvedValueOnce({ status: 200, data: exemplo.delete_response }).mockRejectedValueOnce(boom);
    const err = await deleteTransactions([4501, 9, 10], "org-1").catch((e) => e);
    expect(err).toBe(boom);
    expect(err.trashed).toEqual([TRASHED]);
    expect(apiClient.delete).toHaveBeenCalledTimes(2);
  });
});

describe("POST /transactions/trash/{id}/restore", () => {
  it("restaura com o id devolvido pelo DELETE e devolve as mesmas linhas", async () => {
    apiClient.delete.mockResolvedValueOnce({ status: 200, data: exemplo.delete_response });
    apiClient.post.mockResolvedValueOnce({ status: 200, data: exemplo.restore_response });
    const { trashId } = await deleteTransaction(4501, "org-1");
    const r = await restoreTrash(trashId, "org-1");
    expect(apiClient.post).toHaveBeenCalledWith(`/transactions/trash/${exemplo.delete_response.trash_id}/restore`, undefined, ORG);
    expect(r).toEqual(TRASHED);
  });
  it("422 do passo ('a conta não existe mais') sobe com a mensagem do servidor intacta", async () => {
    const boom = { response: { status: 422, data: exemplo.error_422_account_gone } };
    apiClient.post.mockRejectedValueOnce(boom);
    await expect(restoreTrash("x", "org-1")).rejects.toBe(boom);
    expect(boom.response.data.detail.message).toMatch(/^Não foi possível restaurar: a conta/);
  });
  it("sem id de lixeira não faz pedido", async () => {
    await expect(restoreTrash(null, "org-1")).rejects.toThrow();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
