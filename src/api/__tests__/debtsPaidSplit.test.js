import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import split from "../__fixtures__/debt_paid_split.example.json";
import * as api from "../debts";

vi.mock("../client", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), request: vi.fn() } }));

beforeEach(() => { apiClient.get.mockReset(); apiClient.get.mockResolvedValue({ data: split, headers: {} }); });

describe("E30 GET /v1/debts/paid-split", () => {
  it("pede o período inclusivo da organização e devolve o corpo como veio", async () => {
    expect(await api.getDebtPaidSplit("org-1", { start: "2025-12-01", end: "2027-01-31" })).toBe(split);
    expect(apiClient.get).toHaveBeenLastCalledWith("/debts/paid-split", { params: { organization_id: "org-1", start: "2025-12-01", end: "2027-01-31" } });
  });

  it("o exemplo do contrato traz as sete chaves e o motivo de cada excluída", () => {
    expect(Object.keys(split)).toEqual(["period", "interest", "principal", "fees", "total_paid", "by_debt", "excluded"]);
    expect(split.excluded.map((e) => e.reason)).toEqual(["split_unknown"]);
    expect(split.fees.total).toBeNull(); // nada somado nunca é "0.00"
  });
});
