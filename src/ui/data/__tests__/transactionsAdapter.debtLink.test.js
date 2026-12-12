import { describe, expect, it } from "vitest";
import fixture from "../../../api/__fixtures__/transactions_debt.example.json";
import { mapApiTransactionToUi } from "../transactionsAdapter.js";
import { stampCurrency, unwrapMoney } from "../../../api/money";

/* O caminho de `listTransactions`: carimba a moeda da linha e desembrulha o dinheiro; depois o adaptador da tela. */
const fromWire = (raw) => mapApiTransactionToUi(unwrapMoney(stampCurrency(raw, "value")));

describe("mapApiTransactionToUi: debt_link (B7, R-TX7)", () => {
  it("leva o vínculo da parcela até a linha, com todos os campos", () => {
    const row = fromWire(fixture.transaction_with_debt_link);
    expect(row.debtLink).toEqual(fixture.transaction_with_debt_link.debt_link);
    expect(row.debtLink).toMatchObject({ role: "installment", installment_number: 13, installments_total: 48, debt_name: "Financiamento do carro" });
  });

  it("a linha de custo (role movement_cost) também carrega o vínculo", () => {
    const row = fromWire(fixture.transactions_filtered_with_cost_row.data[0]);
    expect(row.debtLink.role).toBe("movement_cost");
  });

  it("sem vínculo (ausente ou null) vira null, nunca undefined", () => {
    const { debt_link: _drop, ...semCampo } = fixture.transaction_with_debt_link;
    expect(fromWire(semCampo).debtLink).toBeNull();
    expect(fromWire({ ...fixture.transaction_with_debt_link, debt_link: null }).debtLink).toBeNull();
  });
});
