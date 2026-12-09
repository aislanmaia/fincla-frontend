/**
 * O contrato de Transações com dívidas (SPEC-telas B7 §4; SPEC-backend §4C.4/§4C.8, E24).
 *
 * `transactions_debt.example.json` é cópia byte a byte de `fincla-api/docs/contracts/transactions_debt.example.json`
 * (pacote D3a). Os goldens abaixo vêm da SPEC (dezembro/2026: quitação −50.010,00; novembro/2026: entrada +20.000,00),
 * não da execução do código: são conferidos contra o que a tela lê depois do `unwrapMoney`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../client";
import fixture from "../__fixtures__/transactions_debt.example.json";
import { getTransactionsSummary } from "../transactions";
import { listDebtMovements } from "../debtMovements";
import { debtBadgeLabel } from "../../ui/features/transactions/debtMovementRows.js";

vi.mock("../client", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), request: vi.fn() } }));

beforeEach(() => {
  apiClient.get.mockReset();
});

const summaryOf = async (raw) => {
  apiClient.get.mockResolvedValue({ data: raw, headers: {} });
  return getTransactionsSummary({});
};

describe("transactions_debt.example.json", () => {
  it("traz as quatro chaves que a tela lê", () => {
    expect(Object.keys(fixture).sort()).toEqual([
      "transaction_with_debt_link",
      "transactions_filtered_with_cost_row",
      "transactions_summary_with_debt_movements",
      "transactions_summary_with_debt_received",
    ]);
  });

  it("debt_link da parcela tem os oito campos de B7 §4", () => {
    const link = fixture.transaction_with_debt_link.debt_link;
    expect(Object.keys(link).sort()).toEqual(
      ["debt_id", "debt_name", "debt_status", "installment_number", "installments_total", "origin", "part", "role"],
    );
    expect(link).toMatchObject({ role: "installment", installment_number: 13, installments_total: 48 });
  });

  it("o selo sai do debt_link: 'Financiamento do carro · 13/48'", () => {
    expect(debtBadgeLabel(fixture.transaction_with_debt_link.debt_link)).toBe("Financiamento do carro · 13/48");
  });

  it("com filtro, a linha de custo vem comum e abre com role movement_cost (R-TX6)", () => {
    const linha = fixture.transactions_filtered_with_cost_row.data[0];
    expect(linha.description).toBe("Juros · Quitação · Financiamento do carro");
    expect(linha.debt_link.role).toBe("movement_cost");
    expect(linha.value).toEqual({ amount: "606.83", currency: "BRL" });
  });
});

describe("golden de dezembro/2026 (quitação, sem entrada)", () => {
  it("4 números, soma da lista −54.006,40 e 8 linhas (7 transações + 1 movimentação)", async () => {
    const s = await summaryOf(fixture.transactions_summary_with_debt_movements);
    expect(s.total_income).toBe(0);
    expect(s.total_expenses).toBe(4603.23);
    expect(s.balance).toBe(-4603.23);
    expect(s.debt_movements.paydown).toBe(49403.17);
    expect(s.debt_movements.received).toBeNull();
    expect(s.debt_movements.list_sum).toBe(-54006.4);
    expect(s.total_transactions + s.debt_movements.count).toBe(8);
  });

  it("a soma da lista é o resultado menos o abatimento: −4.603,23 − 49.403,17", async () => {
    const s = await summaryOf(fixture.transactions_summary_with_debt_movements);
    expect(Math.round((s.balance - s.debt_movements.paydown) * 100)).toBe(Math.round(s.debt_movements.list_sum * 100));
  });

  it("as listas por moeda ficam na forma do fio (não colapsam em número)", async () => {
    const s = await summaryOf(fixture.transactions_summary_with_debt_movements);
    expect(s.debt_movements.paydown_by_currency).toEqual([{ amount: "49403.17", currency: "BRL" }]);
    expect(s.debt_movements.list_sum_by_currency).toEqual([{ amount: "-54006.40", currency: "BRL" }]);
    expect(s.debt_movements.received_by_currency).toEqual([]);
  });
});

describe("golden de novembro/2026 (empréstimo recebido)", () => {
  it("received 20.000,00, count 1, soma da lista 19.650,00; Receitas e Resultado sem a entrada", async () => {
    const s = await summaryOf(fixture.transactions_summary_with_debt_received);
    expect(s.debt_movements.received).toBe(20000);
    expect(s.debt_movements.paydown).toBeNull();
    expect(s.debt_movements.count).toBe(1);
    expect(s.debt_movements.list_sum).toBe(19650);
    expect(s.total_income).toBe(0);
    expect(s.total_expenses).toBe(350);
    expect(s.balance).toBe(-350);
    expect(s.total_transactions + s.debt_movements.count).toBe(2);
  });

  it("ausência não vira zero: paydown null continua null", async () => {
    const s = await summaryOf(fixture.transactions_summary_with_debt_received);
    expect(s.debt_movements.paydown).toBeNull();
    expect(s.debt_movements.paydown).not.toBe(0);
  });
});

describe("E24 GET /v1/debt-movements", () => {
  it("manda organization_id e o período; conta, dívida e estornadas só quando pedidas", async () => {
    apiClient.get.mockResolvedValue({ data: { items: [] }, headers: {} });
    await listDebtMovements("org-1", { dateStart: "2026-12-01", dateEnd: "2026-12-31" });
    expect(apiClient.get).toHaveBeenLastCalledWith("/debt-movements", {
      params: { organization_id: "org-1", date_start: "2026-12-01", date_end: "2026-12-31" },
    });
    await listDebtMovements("org-1", { dateStart: "2026-12-01", dateEnd: "2026-12-31", accountId: "acc-1" });
    expect(apiClient.get.mock.calls.at(-1)[1].params.account_id).toBe("acc-1");
  });

  it("devolve os itens como vieram (dinheiro na forma do fio)", async () => {
    const item = { id: "m1", kind: "settlement", signed_amount: { amount: "-50010.00", currency: "BRL" } };
    apiClient.get.mockResolvedValue({ data: { items: [item] }, headers: {} });
    const r = await listDebtMovements("org-1", { dateStart: "2026-12-01", dateEnd: "2026-12-31" });
    expect(r.items[0].signed_amount).toEqual({ amount: "-50010.00", currency: "BRL" });
  });
});
