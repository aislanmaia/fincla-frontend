/**
 * Contrato do simulador de Dívidas (E25, E26): `debt_simulation.example.json`, cópia de
 * `fincla-api/docs/contracts/debt_simulation.example.json` (commit 9d2d1b09 do D4); a igualdade byte a byte foi conferida com `cmp` contra a worktree do BE na hora da cópia, estes testes só leem o arquivo. Chaves lidas pelos tipos: `debtsContractKeys.ts`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sim from "../__fixtures__/debt_simulation.example.json";
import { fmtDate, fmtEstimate, fmtMoney } from "../../ui/features/debts/model/debtFormat.js";
import { errorMessage, isKnownWarning, warningText } from "../../ui/features/debts/model/debtMessages.js";

const SCENARIO_KEYS = ["payoff_estimate", "payoff_scenarios", "payoff_scenarios_settle_on", "payoff_scenarios_unsupported", "errors"];
const comparisons = (r) => Object.values(r.scenarios).filter(Boolean);

describe("fixture debt_simulation (cópia do BE)", () => {
  it("o arquivo é JSON válido e traz exatamente as chaves de SPEC-backend §7.4", () => {
    const raw = readFileSync(path.resolve(__dirname, "../__fixtures__/debt_simulation.example.json"), "utf8");
    expect(JSON.parse(raw)).toEqual(sim);
    expect(Object.keys(sim).sort()).toEqual([...SCENARIO_KEYS].sort());
  });

  it("E25: valores da estimativa saem formatados; a cotação do banco vem com origem, evento e desconto", () => {
    const e = sim.payoff_estimate;
    expect(e.calculation.status).toBe("estimated");
    expect(fmtEstimate(e.amount)).toMatch(/^≈ R\$ /);
    for (const key of ["amount_if_open_paid", "principal_not_due", "pro_rata_interest", "due_open", "principal_outstanding", "future_interest", "discount"]) {
      expect(fmtMoney(e[key]), key).toMatch(/^R\$ /);
    }
    expect(Array.isArray(e.open_installments)).toBe(true);
    const q = e.lender_quote;
    expect(fmtMoney(q.amount)).toBe("R$ 50.010,00");
    expect(fmtMoney(q.discount)).toBe("R$ 17.434,68");
    expect(q.source).toBe("bank_app");
    expect(q.event_id).toBeTruthy();
    expect(fmtDate(q.quoted_on)).toBeTruthy();
  });

  it("E26 sem settle_on: settlement_amount é null nos dois cenários; months_saved e net_saving são lidos", () => {
    const r = sim.payoff_scenarios;
    expect(r.supported).toBe(true);
    for (const c of comparisons(r)) {
      expect(c.settlement_amount).toBeNull();
      expect(Number.isInteger(c.delta.months_saved)).toBe(true);
      expect(fmtMoney(c.delta.interest_saved)).toMatch(/^R\$ /);
      expect(fmtMoney(c.delta.new_installment)).toMatch(/^R\$ /);
      expect(c.delta.net_saving === null || fmtMoney(c.delta.net_saving) !== "—").toBe(true);
      expect(c.base.balance_series.length).toBeGreaterThan(0);
      expect(c.alternative.balance_series[0]).toMatchObject({ date: expect.any(String), principal: { amount: expect.any(String) } });
      expect(fmtMoney(c.alternative.total_to_pay)).toMatch(/^R\$ /);
    }
  });

  it("E26: last_installment é null nos 6 resumos do exemplo (o tipo aceita null; a tela não formata sem checar)", () => {
    const summaries = ["payoff_scenarios", "payoff_scenarios_settle_on"].flatMap((k) => comparisons(sim[k]).flatMap((c) => [c.base, c.alternative]));
    expect(summaries).toHaveLength(8 - 2);
    for (const summary of summaries) expect(summary.last_installment).toBeNull();
    expect(fmtMoney(summaries[0].last_installment)).toBe("—");
  });

  it("E26 com settle_on: settlement_amount traz o valor da quitação naquela data", () => {
    const r = sim.payoff_scenarios_settle_on;
    expect(r.as_of).toBe("2026-12-05");
    const [first] = comparisons(r);
    expect(fmtMoney(first.settlement_amount)).toBe("R$ 35.068,28");
  });

  it("E26 sem suporte: cenários null, supported false, e o cálculo diz o estado", () => {
    const r = sim.payoff_scenarios_unsupported;
    expect(r.supported).toBe(false);
    expect(r.scenarios).toEqual({ reduce_term: null, reduce_payment: null });
    expect(r.calculation.status).toBe("declared");
  });

  it("todo aviso do exemplo tem texto no FE (A4.1)", () => {
    const all = [
      ...sim.payoff_estimate.calculation.warnings,
      ...["payoff_scenarios", "payoff_scenarios_settle_on", "payoff_scenarios_unsupported"].flatMap((k) => [
        ...sim[k].calculation.warnings,
        ...comparisons(sim[k]).flatMap((c) => [...c.base_warnings, ...c.alternative_warnings]),
      ]),
    ];
    for (const w of all) expect(isKnownWarning(w.code), w.code).toBe(true);
    expect(all.length).toBeGreaterThan(0);
    for (const w of sim.payoff_estimate.calculation.warnings) expect(warningText(w, { currency: "BRL" })).toBeTruthy();
  });

  it("todo erro do exemplo tem texto (C-Erros); o timeout 503 manda tentar de novo em N segundos", () => {
    expect(sim.errors.map((e) => e.error)).toEqual(["PREPAYMENT_EXCEEDS_BALANCE", "DEBT_SCENARIO_INVALID", "DEBT_SIMULATION_TIMEOUT"]);
    for (const e of sim.errors) expect(errorMessage(e, { currency: "BRL" }).text, e.error).toBeTruthy();
    expect(errorMessage(sim.errors[2]).retryAfterSeconds).toBe(2);
  });
});
