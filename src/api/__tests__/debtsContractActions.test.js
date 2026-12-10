/**
 * Contrato das ações de Dívidas (E16, E19, E22, E23, E29, E24): `debt_actions.example.json`, cópia de
 * `fincla-api/docs/contracts/debt_actions.example.json` (commit 433376f2 do D3b); a igualdade byte a byte foi conferida com `cmp` contra a worktree do BE na hora da cópia, estes testes só leem o arquivo. As chaves lidas pelos tipos estão em
 * `debtsContractKeys.ts` (tsc); aqui as funções puras do modelo leem os valores que as telas usam.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import actions from "../__fixtures__/debt_actions.example.json";
import { fmtMoney, fmtEstimate, fmtSignedMoney } from "../../ui/features/debts/model/debtFormat.js";
import { errorMessage, isKnownWarning, warningText } from "../../ui/features/debts/model/debtMessages.js";

const ACTION_KEYS = [
  "errors", "mark_paid_response", "mark_paid_with_excess_response", "movements", "movements_received",
  "prepayment_declared_response", "prepayment_preview", "prepayment_response", "settle_preview",
  "settle_response", "settle_undo_response",
];

const warningsOf = (obj) => [
  ...(obj.warnings ?? []),
  ...(obj.debt?.calculation?.warnings ?? []),
  ...(obj.calculation?.warnings ?? []),
];

describe("fixture debt_actions (cópia do BE)", () => {
  it("o arquivo é JSON válido e traz exatamente as chaves de SPEC-backend §7.4", () => {
    const raw = readFileSync(path.resolve(__dirname, "../__fixtures__/debt_actions.example.json"), "utf8");
    expect(JSON.parse(raw)).toEqual(actions);
    expect(Object.keys(actions).sort()).toEqual(ACTION_KEYS);
  });

  it("E16 sem excesso: excess é null; com excesso: movimento de extra + escolha + outcome", () => {
    expect(actions.mark_paid_response.excess).toBeNull();
    const { excess } = actions.mark_paid_with_excess_response;
    expect(excess.movement.kind).toBe("prepayment");
    expect(excess.application).toBe("reduce_term");
    expect(fmtMoney(excess.movement.amount)).toBe("R$ 1.000,00");
    expect(Number.isInteger(excess.outcome.remaining_before)).toBe(true);
    expect(excess.outcome.remaining_before).toBeGreaterThanOrEqual(excess.outcome.remaining_after);
    expect(fmtMoney(excess.outcome.installment_after)).toMatch(/^R\$ /);
  });

  it("E19: outcome traz remaining_before/remaining_after inteiros e a parcela antes/depois", () => {
    const { outcome, movement, account_created: created } = actions.prepayment_response;
    expect(outcome.remaining_before).toBe(36);
    expect(outcome.remaining_after).toBe(23);
    expect(fmtMoney(outcome.principal_reduction)).toBe("R$ 15.000,00");
    expect(outcome.penalty).toBeNull();
    expect(fmtMoney(outcome.installment_before)).toBe(fmtMoney(outcome.installment_after));
    expect(fmtSignedMoney(movement.signed_amount)).toMatch(/^−R\$ 15\.000,00$/);
    expect(created).toMatchObject({ id: expect.any(String), name: expect.any(String) });
  });

  it("E29: as duas opções leem months_saved, interest_saved e net_saving (null sem multa)", () => {
    const { options, penalty } = actions.prepayment_preview;
    expect(penalty).toBeNull();
    for (const key of ["reduce_term", "reduce_payment"]) {
      const o = options[key];
      expect(Number.isInteger(o.months_saved)).toBe(true);
      expect(Number.isInteger(o.remaining_after)).toBe(true);
      expect(fmtMoney(o.interest_saved)).toMatch(/^R\$ /);
      expect(fmtMoney(o.installment_after)).toMatch(/^R\$ /);
      expect(fmtMoney(o.last_installment)).toMatch(/^R\$ /);
      expect(o.net_saving).toBeNull();
    }
    expect(options.reduce_term.months_saved).toBe(9);
  });

  it("E27/E22: a divisão da quitação lê pago, principal, custo, juros que deixa de pagar e estimativa da época", () => {
    const { split, open_installments: open, account_effect: effect } = actions.settle_preview;
    expect(fmtMoney(split.paid)).toBe("R$ 50.010,00");
    expect(fmtMoney(split.principal)).toBe("R$ 49.403,17");
    expect(fmtMoney(split.cost)).toBe("R$ 606,83");
    expect(split.principal_discount).toBeNull();
    expect(fmtEstimate(split.estimate_at_the_time)).toMatch(/^≈ R\$ /);
    expect(Array.isArray(open)).toBe(true);
    expect(fmtSignedMoney(effect.signed_amount)).toMatch(/^−R\$ /);
    const response = actions.settle_response;
    expect(response.split).toEqual(split);
    expect(Array.isArray(response.trashed_transaction_ids)).toBe(true);
    expect(response.movement.kind).toBe("settlement");
  });

  it("E23: desfazer a quitação devolve parcelas a confirmar e o total delas", () => {
    const r = actions.settle_undo_response;
    expect(Array.isArray(r.to_confirm)).toBe(true);
    for (const installment of r.to_confirm) expect(fmtMoney(installment.amount)).toMatch(/^R\$ /);
    expect(fmtMoney(r.to_confirm_total)).toMatch(/^R\$ /);
    expect(r.undo.method).toMatch(/^(POST|DELETE|PATCH)$/);
  });

  it("E24: movimentações têm tipo, rótulo, valor com sinal e a dívida de origem", () => {
    for (const m of [...actions.movements.items, ...actions.movements_received.items]) {
      expect(["disbursement", "prepayment", "settlement"]).toContain(m.kind);
      expect(m.label).toBeTruthy();
      expect(fmtSignedMoney(m.signed_amount)).toMatch(/^[−+]R\$ /);
      expect(m.debt.name).toBeTruthy();
    }
    expect(actions.movements_received.items[0].kind).toBe("disbursement");
  });

  it("toda escrita traz um undo que a tela reenvia como está (R-G13)", () => {
    for (const key of ["mark_paid_response", "mark_paid_with_excess_response", "prepayment_response", "settle_response", "settle_undo_response"]) {
      const { undo } = actions[key];
      expect(undo.method, key).toMatch(/^(POST|DELETE|PATCH)$/);
      expect(undo.path, key).toMatch(/^\/v1\//);
    }
  });

  it("todo aviso do exemplo tem texto no FE (A4.1)", () => {
    for (const key of ACTION_KEYS.filter((k) => k !== "errors" && k !== "movements" && k !== "movements_received")) {
      for (const w of warningsOf(actions[key])) {
        expect(isKnownWarning(w.code), `${key}: ${w.code}`).toBe(true);
        const text = warningText(w, { currency: "BRL" });
        expect(text === null || text.length > 0, `${key}: ${w.code}`).toBe(true);
      }
    }
  });

  it("todo erro do exemplo tem texto (C-Erros), no formato {status, error, params}", () => {
    expect(actions.errors.map((e) => e.error)).toEqual(["PREPAYMENT_EXCEEDS_BALANCE", "DEBT_EXCESS_APPLICATION_REQUIRED", "DEBT_MOVEMENT_DATE_IN_FUTURE"]);
    for (const e of actions.errors) expect(errorMessage(e, { currency: "BRL" }).text, e.error).toBeTruthy();
    // PREPAYMENT_EXCEEDS_BALANCE cita o teto do BE, com a moeda da dívida.
    expect(errorMessage(actions.errors[0], { currency: "BRL" }).text).toContain("49.403,17");
  });
});
