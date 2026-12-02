import { describe, expect, it } from "vitest";
import { FC, FC_MODAL, editTransactionSearch, isRealYmd, mergeNavSearch, simulationTipoFromUrl, simulationTipoToUrl } from "../searchContract.js";

describe("searchContract", () => {
  it("mergeNavSearch põe new=card só quando pedido e não deixa o parâmetro vazar para outra tela", () => {
    expect(mergeNavSearch({}, "cards", { newCard: true })).toMatchObject({ new: "card" });
    expect(mergeNavSearch({ new: "card" }, "cards", {})).not.toHaveProperty("new");
    expect(mergeNavSearch({ new: "card" }, "dashboard", {})).not.toHaveProperty("new");
  });

  it("mergeNavSearch não deixa os atalhos do Extrato do cartão (semana, linha em destaque, busca, categoria) vazarem para outra tela", () => {
    const prev = { [FC.HUB_CARD]: "c", [FC.LEDGER_INVOICE]: "2026-11", [FC.LEDGER_CATEGORY]: "x", [FC.LEDGER_SEARCH]: "q", [FC.LEDGER_KIND]: "refund", [FC.LEDGER_WEEK]: "2026-11-09..2026-11-15", [FC.LEDGER_ROW]: "9" };
    expect(mergeNavSearch(prev, "dashboard", {})).toEqual({});
  });

  it("mergeNavSearch abre /transactions num período e conta (conciliação concluída, fincla-api#508)", () => {
    const next = mergeNavSearch({}, "transactions", { accountId: "acc-1", txFrom: "2026-09-01", txTo: "2026-09-24" });
    expect(next).toEqual({ [FC.TX_ACCOUNT]: "acc-1", [FC.TX_FROM]: "2026-09-01", [FC.TX_TO]: "2026-09-24" });
  });

  it("mergeNavSearch ignora período pela metade ou invertido", () => {
    expect(mergeNavSearch({}, "transactions", { txFrom: "2026-09-01" })).toEqual({});
    expect(mergeNavSearch({}, "transactions", { txFrom: "2026-09-24", txTo: "2026-09-01" })).toEqual({});
  });

  it("editTransactionSearch abre o painel de edição e preserva o resto da URL", () => {
    expect(editTransactionSearch({ fc_inv: "2026-10", [FC.TX]: "1" }, 42)).toEqual({ fc_inv: "2026-10", [FC.TX]: "42", [FC.MODAL]: FC_MODAL.EDIT_TRANSACTION });
  });

  it("simulationTipoToUrl e fromUrl são inversos para tipos conhecidos", () => {
    expect(simulationTipoToUrl("despesa_recorrente")).toBe("recurring_expense");
    expect(simulationTipoFromUrl("recurring_expense")).toBe("despesa_recorrente");
  });

  it("simulationTipoFromUrl retorna null para valor desconhecido", () => {
    expect(simulationTipoFromUrl("nope")).toBeNull();
    expect(simulationTipoFromUrl("")).toBeNull();
  });

  it("mergeNavSearch preserva auth e aplica fc_* pedidos", () => {
    const prev = {
      invite_token: "keep",
      [FC.CATEGORY]: "old",
      [FC.ADD]: "1",
    };
    const out = mergeNavSearch(prev, "transactions", {
      filterCat: "Alimentação",
      autoOpenAdd: true,
    });
    expect(out.invite_token).toBe("keep");
    expect(out[FC.CATEGORY]).toBe("Alimentação");
    expect(out[FC.ADD]).toBe("1");
  });

  it("mergeNavSearch leva várias categorias juntas, separadas por vírgula", () => {
    const out = mergeNavSearch({}, "transactions", { filterCat: ["a", " b ", "", null] });
    expect(out[FC.CATEGORY]).toBe("a,b");
  });

  it("mergeNavSearch para Planejamento: 'Criar orçamento' leva new=budget e a categoria (sem fc_add)", () => {
    const out = mergeNavSearch({}, "planning", { area: "budgets", newBudget: true, filterCat: "t1" });
    expect(out[FC.NEW_CARD]).toBe("budget");
    expect(out.new).toBe("budget");
    expect(out[FC.CATEGORY]).toBe("t1");
    expect(out[FC.ADD]).toBeUndefined();
  });

  it("mergeNavSearch: new=budget não vaza para a próxima navegação, e newCard continua new=card", () => {
    expect(mergeNavSearch({ new: "budget", [FC.CATEGORY]: "t1" }, "cards", {})).toEqual({});
    expect(mergeNavSearch({}, "cards", { newCard: true }).new).toBe("card");
  });

  it("mergeNavSearch define simulação com autoOpenModal + autoTipo", () => {
    const out = mergeNavSearch(
      { token: "x" },
      "simulation",
      { autoOpenModal: true, autoTipo: "despesa_recorrente" },
    );
    expect(out.token).toBe("x");
    expect(out[FC.SIM_OPEN]).toBe("1");
    expect(out[FC.SIM_ITEM]).toBe("recurring_expense");
  });

  it("mergeNavSearch limpa fc_modal ao navegar", () => {
    const prev = { [FC.MODAL]: FC_MODAL.NEW_TRANSACTION, [FC.TX]: "550e8400-e29b-41d4-a716-446655440000", [FC.HUB_CARD]: "2" };
    const out = mergeNavSearch(prev, "dashboard", {});
    expect(out[FC.MODAL]).toBeUndefined();
    expect(out[FC.TX]).toBeUndefined();
    expect(out[FC.HUB_CARD]).toBeUndefined();
  });

  it("mergeNavSearch não vaza os filtros do deep link de Lançamentos para outras telas", () => {
    const prev = { [FC.TX_FROM]: "2026-10-01", [FC.TX_TO]: "2026-10-31", [FC.TX_TYPE]: "expense", [FC.TX_STATUS]: "paid", invite_token: "t" };
    const out = mergeNavSearch(prev, "dashboard", {});
    expect(out).toEqual({ invite_token: "t" });
  });

  it("isRealYmd valida calendário de verdade", () => {
    expect(isRealYmd("2026-10-31")).toBe(true);
    expect(isRealYmd("2028-02-29")).toBe(true);
    for (const bad of ["2026-02-29", "2026-04-31", "2026-00-10", "2026-10-00", "2026-1-1", "", null, undefined, 20261001]) {
      expect(isRealYmd(bad)).toBe(false);
    }
  });
});
