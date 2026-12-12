import { afterEach, describe, expect, it } from "vitest";

import { clearCurrencyRegistry, setCurrencyRegistry } from "../../../../money/currencyRegistry.js";
import family from "../../../../../api/__fixtures__/debt_family.example.json";
import { metaLine, termsFields } from "../../detail/debtDetailModel.js";
import { productTypeLabel } from "../debtFormat.js";
import { LEGAL_CAP_TEXT, SCOPE_NOTE, anchorText, ifNoPaymentRows, isOverdraft, isRevolving, nextChargeText, paidSinceRows, payoffOutcome, revolvingRateText } from "../revolvingModel.js";

const calc = family.detail_overdraft_calculated;
const declared = family.detail_overdraft_declared;
const block = calc.revolving;
afterEach(() => clearCurrencyRegistry());

describe("cheque especial: o que é e o que não é", () => {
  it("só `amortization: revolving` é calculado; o declarado tem o mesmo tipo e nenhum bloco", () => {
    expect(isOverdraft(calc)).toBe(true);
    expect(isOverdraft(declared)).toBe(true);
    expect(isRevolving(calc)).toBe(true);
    expect(isRevolving(declared)).toBe(false);
    expect(isOverdraft(family.detail_calculated)).toBe(false);
    expect(productTypeLabel("overdraft")).toBe("Cheque especial");
  });
});

describe("bloco calculado", () => {
  it("taxa mensal com a anual, sem jargão", () => {
    expect(revolvingRateText(block)).toBe("8,00% ao mês · 151,82% ao ano");
    expect(revolvingRateText({ ...block, rate_annual: null })).toBe("8,00% ao mês");
    expect(revolvingRateText(null)).toBe("—");
  });

  it("sem pagar: 3, 6 e 12 meses, com a data e o saldo na moeda da dívida", () => {
    const rows = ifNoPaymentRows(block, "BRL");
    expect(rows.map((r) => r.label)).toEqual(["em 3 meses", "em 6 meses", "em 12 meses"]);
    expect(rows[0]).toMatchObject({ date: "05/03/2027" });
    expect(rows[0].value).toMatch(/1\.343,15/);
    expect(rows[0].value).toMatch(/R\$/);
    expect(ifNoPaymentRows(null, "BRL")).toEqual([]);
  });

  it("moeda da dívida: saldo em dólar leva o símbolo da moeda, nunca R$", () => {
    const usd = ifNoPaymentRows({ if_no_payment: [{ months: 3, on: "2027-03-05", balance: { amount: "10.00", currency: "USD" } }] }, "USD");
    expect(usd[0].value).not.toMatch(/R\$/);
    expect(usd[0].value).toMatch(/10,00/);
  });

  it("próxima cobrança: data e os juros dela; cada parte ausente some, nunca vira zero", () => {
    expect(nextChargeText(block, "BRL")).toMatch(/^10\/12\/2026 · juros de R\$\s80,00$/);
    expect(nextChargeText({ ...block, monthly_interest_now: null }, "BRL")).toBe("10/12/2026");
    expect(nextChargeText({ ...block, next_charge_date: null }, "BRL")).toBe("—");
  });

  it("já pago: só aparece quando houve pagamento", () => {
    expect(paidSinceRows(block, "BRL")).toEqual([]);
    const paid = paidSinceRows({ paid_since_anchor: { interest: { amount: "80.00", currency: "BRL" }, principal: { amount: "20.00", currency: "BRL" } } }, "BRL");
    expect(paid.map((r) => r.label)).toEqual(["Juros", "Abate a dívida"]);
  });

  it("origem do saldo: informado × anotado do banco", () => {
    expect(anchorText(block, "BRL")).toMatch(/^Saldo informado em 10\/11\/2026/);
    expect(anchorText({ ...block, anchor: { ...block.anchor, source: "observed" } }, "BRL")).toMatch(/^Saldo do banco em/);
  });

  it("textos fixos: o limite legal de 8% ao mês e o escopo do cálculo", () => {
    expect(LEGAL_CAP_TEXT).toMatch(/8% ao mês/);
    expect(LEGAL_CAP_TEXT).toMatch(/limite legal/);
    expect(SCOPE_NOTE).toMatch(/IOF/);
    expect(SCOPE_NOTE).toMatch(/juros diários/);
  });
});

describe("plano “pagando X por mês” (E31)", () => {
  const plan = family.revolving_payoff;

  it("termina: meses, data da quitação e juros no total", () => {
    const out = payoffOutcome(plan, "BRL");
    expect(out.kind).toBe("ok");
    expect(out.headline).toBe("Quita em 5 meses");
    expect(out.rows.map((r) => [r.key, r.value.replace(/\s/g, " ")])).toEqual([
      ["months", "5 meses"], ["payoff_date", "10/04/2027"], ["total_interest", "R$ 209,34"], ["total_paid", "R$ 1.209,34"], ["last_payment", "R$ 9,34"],
    ]);
  });

  it("1 mês é singular", () => {
    expect(payoffOutcome({ ...plan, months: 1 }, "BRL").headline).toBe("Quita em 1 mês");
  });

  it("não termina porque o pagamento não cobre os juros: o texto diz “os juros do mês são maiores que o pagamento”", () => {
    const out = payoffOutcome({ ...plan, never_ends: true, monthly_interest: { amount: "80.00", currency: "BRL" }, monthly_payment: { amount: "50.00", currency: "BRL" }, exceeds_horizon: false, months: null, payoff_date: null, total_interest: null, total_paid: null, last_payment: null }, "BRL");
    expect(out.kind).toBe("never_ends");
    expect(out.headline).toBe("Não termina");
    expect(out.detail).toMatch(/os juros do mês são R\$\s80,00, maiores que o pagamento/);
    expect(out.rows).toEqual([]);
  });

  it("pagamento igual aos juros também não termina, e o texto não diz “maiores”", () => {
    const out = payoffOutcome({ ...plan, never_ends: true, monthly_interest: { amount: "80.00", currency: "BRL" }, monthly_payment: { amount: "80.00", currency: "BRL" }, months: null }, "BRL");
    expect(out.detail).toMatch(/iguais ao pagamento/);
    expect(out.detail).not.toMatch(/maiores/);
  });

  it("não termina por passar do horizonte: o texto diz “50 anos”, e não o dos juros", () => {
    const out = payoffOutcome({ ...plan, never_ends: false, exceeds_horizon: true, months: null, payoff_date: null, total_interest: null, total_paid: null, last_payment: null }, "BRL");
    expect(out.kind).toBe("exceeds_horizon");
    expect(out.headline).toBe("Não termina");
    expect(out.detail).toMatch(/50 anos/);
    expect(out.detail).not.toMatch(/juros do mês/);
  });

  it("declarado: o BE devolve tudo nulo e a tela só diz que falta a taxa", () => {
    const out = payoffOutcome({ ...plan, calculation: { ...plan.calculation, status: "declared" }, never_ends: null, exceeds_horizon: null, months: null, payoff_date: null, total_interest: null, total_paid: null, last_payment: null }, "BRL");
    expect(out.kind).toBe("declared");
    expect(out.rows).toEqual([]);
  });

  it("resposta sem meses e sem motivo: “—”, nada de zero", () => {
    const out = payoffOutcome({ ...plan, never_ends: null, exceeds_horizon: null, months: null }, "BRL");
    expect(out).toMatchObject({ kind: "unknown", headline: "—" });
  });

  it("sem resposta: nada", () => {
    expect(payoffOutcome(null, "BRL")).toBeNull();
  });
});

describe("detalhe: cabeçalho e termos do cheque especial", () => {
  it("a meta não diz “parcelas informadas” no declarado", () => {
    expect(metaLine(declared)).toBe("Banco D · Cheque especial");
    expect(metaLine(calc)).toBe("Banco D · Cheque especial");
    expect(metaLine(calc, { isMobile: true })).toBe("Cheque especial · Banco D");
  });

  it("termos: saldo, data do saldo e juros; nada de parcela, tarifa ou 1ª parcela", () => {
    const fields = termsFields(calc);
    expect(fields.map((f) => f.key)).toEqual(["principal", "since", "rate", "currency", "version"]);
    expect(fields.find((f) => f.key === "since").value).toBe("10/11/2026");
    expect(fields.find((f) => f.key === "rate").value).toBe("8,00% ao mês");
  });

  it("termos do declarado: juros “—”, não zero", () => {
    setCurrencyRegistry([{ code: "BRL", name: "Real brasileiro", symbol: "R$", decimal_places: 2, is_active: true }]);
    expect(termsFields(declared).find((f) => f.key === "rate").value).toBe("—");
  });
});
