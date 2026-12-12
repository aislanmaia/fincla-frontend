/**
 * `debtMessages.js`: avisos do motor → texto (SPEC-telas A4.1) e erros da API → texto (C-Erros, B6 §6 + fim de C3).
 * Dinheiro dos `params` chega como string na moeda da dívida e sai formatado (R-G19).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import {
  A41_CODES,
  C_ERROS_CODES,
  GENERIC_SAVE_ERROR,
  errorMessage,
  isKnownWarning,
  warningLines,
  warningText,
} from "../debtMessages.js";

const BRL = { currency: "BRL" };
afterEach(() => vi.restoreAllMocks());

describe("A4.1: nenhum aviso da tabela fica sem tradução", () => {
  it("a lista é a da SPEC", () => {
    expect(A41_CODES).toEqual([
      "PAYMENT_MISMATCH", "LAST_INSTALLMENT_DIVERGES", "FIRST_PERIOD_NOT_ONE_MONTH", "IRREGULAR_FIRST_PERIOD_APPROXIMATED",
      "PREPAYMENT_PENALTY_UNKNOWN", "PREPAYMENT_APPLICATION_UNKNOWN", "OBSERVED_BALANCE_DIVERGES", "ESTIMATE_NOT_LENDER_QUOTE",
      "REMAINDER_FOLDED_INTO_NEXT_INSTALLMENT", "OVERPAYMENT_RECORDED", "ZERO_AMORTIZATION", "INSTALLMENT_RECALCULATED",
    ]);
  });
  it("cada código é conhecido (texto ou “não exibido” decidido na SPEC)", () => {
    for (const code of A41_CODES) expect(isKnownWarning(code), code).toBe(true);
  });
});

describe("A4.1 textos exatos", () => {
  it("PAYMENT_MISMATCH maior: diferença, taxa em 3 casas e anual em 2 (golden wave2: 1.875,60 × 1.873,47; 1,795% / 23,81%)", () => {
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { informed: "1875.60", calculated: "1873.47", tolerance: "0.48", implied_rate: "0.0179548" } }, BRL)).toEqual([
      "A parcela do contrato (R$ 1.875,60) é R$ 2,13 maior que a calculada (R$ 1.873,47).",
      "Pela parcela do contrato, a taxa seria ≈ 1,795% ao mês (23,81% ao ano). Pode ser seguro ou tarifa embutida. O Fincla não escolhe sozinho.",
    ]);
  });
  it("PAYMENT_MISMATCH menor, com a taxa vinda como Rate", () => {
    const [first] = warningLines({ code: "PAYMENT_MISMATCH", params: { informed: "1870.00", calculated: "1873.47", implied_rate: { value: "0.01807", period: "month", basis: "effective" } } }, BRL);
    expect(first).toBe("A parcela do contrato (R$ 1.870,00) é R$ 3,47 menor que a calculada (R$ 1.873,47).");
  });
  it("PAYMENT_MISMATCH sem taxa: só a 1ª frase (nada de “NaN%”)", () => {
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { informed: "1875.60", calculated: "1873.47" } }, BRL)).toHaveLength(1);
  });
  it("LAST_INSTALLMENT_DIVERGES (P11): “R$ 4.698,21”", () => {
    expect(warningText({ code: "LAST_INSTALLMENT_DIVERGES", params: { last: "4698.21", regular: "1200.01" } }, BRL)).toBe(
      "A última parcela fica em R$ 4.698,21, diferente das outras, por causa dos centavos arredondados.",
    );
  });
  it("FIRST_PERIOD_NOT_ONE_MONTH e IRREGULAR_FIRST_PERIOD_APPROXIMATED (P12): mesma frase; sem dias, a frase derivada", () => {
    const p12 = "O 1º vencimento tem 45 dias; o banco pode cobrar alguns reais a mais de juros. Se tiver a parcela do contrato, digite ela.";
    expect(warningText({ code: "FIRST_PERIOD_NOT_ONE_MONTH", params: { days: 45 } }, BRL)).toBe(p12);
    expect(warningText({ code: "IRREGULAR_FIRST_PERIOD_APPROXIMATED", params: { days: "45" } }, BRL)).toBe(p12);
    expect(warningText({ code: "IRREGULAR_FIRST_PERIOD_APPROXIMATED", params: {} }, BRL)).toBe(
      "O 1º vencimento fica longe de um mês; o banco pode cobrar alguns reais a mais de juros. Se tiver a parcela do contrato, digite ela.",
    );
  });
  it("PREPAYMENT_PENALTY_UNKNOWN, ESTIMATE_NOT_LENDER_QUOTE, ZERO_AMORTIZATION", () => {
    expect(warningText({ code: "PREPAYMENT_PENALTY_UNKNOWN" }, BRL)).toBe("Multa de antecipação: não informada.");
    expect(warningText({ code: "ESTIMATE_NOT_LENDER_QUOTE" }, BRL)).toBe("o valor oficial vem do banco");
    expect(warningText({ code: "ZERO_AMORTIZATION" }, BRL)).toBe("Com essa taxa, a parcela não abate a dívida: só paga juros.");
  });
  it("PREPAYMENT_APPLICATION_UNKNOWN: a frase; o parágrafo de A9 só com os números da tela", () => {
    expect(warningLines({ code: "PREPAYMENT_APPLICATION_UNKNOWN" }, BRL)).toEqual(["Fica “termina antes · a confirmar”."]);
    expect(warningLines({ code: "PREPAYMENT_APPLICATION_UNKNOWN" }, { ...BRL, nextDueDate: "2027-01-10", installmentIfReduceTerm: "1873.47", installmentIfReducePayment: "1486.50" })).toEqual([
      "Fica “termina antes · a confirmar”.",
      "Quando a parcela de janeiro chegar, o Fincla pergunta se ela veio de R$ 1.873,47 (termina antes) ou de R$ 1.486,50 (parcela menor). Um toque corrige.",
    ]);
  });
  it("OVERPAYMENT_RECORDED e INSTALLMENT_RECALCULATED com dinheiro de params (R-G19)", () => {
    expect(warningText({ code: "OVERPAYMENT_RECORDED", params: { amount: "437.90" } }, BRL)).toBe("A parcela foi paga com R$ 437,90 a mais. O Fincla abate da próxima.");
    expect(warningText({ code: "INSTALLMENT_RECALCULATED", params: { new: "1902.11", installment: 13, previous: "1873.47" } }, BRL)).toBe(
      "A parcela foi recalculada para R$ 1.902,11 porque a 13ª ficou em atraso.",
    );
  });
  it("dinheiro ausente nunca vira “R$ NaN”: o aviso que depende dele não aparece", () => {
    expect(warningText({ code: "OVERPAYMENT_RECORDED", params: {} }, BRL)).toBeNull();
    expect(warningText({ code: "LAST_INSTALLMENT_DIVERGES", params: { last: "x" } }, BRL)).toBeNull();
  });
  it("OBSERVED_BALANCE_DIVERGES e REMAINDER_FOLDED_INTO_NEXT_INSTALLMENT não viram caixa (decididos), sem erro no console", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(warningText({ code: "OBSERVED_BALANCE_DIVERGES", params: {} }, BRL)).toBeNull();
    expect(warningText({ code: "REMAINDER_FOLDED_INTO_NEXT_INSTALLMENT", params: { amount: "0.01" } }, BRL)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
  it("código desconhecido: nada na tela, registro no console de erro", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(warningText({ code: "SOMETHING_NEW", params: {} }, BRL)).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

const err = (error, params = {}, status = 422) => new AxiosError("x", "ERR", undefined, undefined, { status, data: { detail: { error, code: error.toLowerCase(), message: "m", type: "validation", params } } });

describe("C-Erros: nenhum código fica sem texto", () => {
  it("a lista é a de B6 §6 + os códigos novos do fim de C3", () => {
    expect(C_ERROS_CODES).toEqual([
      "PREPAYMENT_EXCEEDS_BALANCE", "SCENARIO_DATE_IN_PAST", "RATE_OUT_OF_RANGE", "TERM_OUT_OF_RANGE", "IMPLIED_RATE_NOT_FOUND",
      "DEBT_HAS_LINKED_PAYMENTS", "DEBT_DIRECTION_NOT_AVAILABLE", "DEBT_MOVEMENT_DATE_IN_FUTURE", "DEBT_CALCULATION_UNAVAILABLE",
      "DEBT_SIMULATION_TIMEOUT", "DEBT_ACCOUNT_INVALID", "ACCESS_DENIED", "DEBT_BUSY", "IDEMPOTENCY_KEY_IN_FLIGHT",
      "DEBT_TERMS_INSUFFICIENT", "DEBT_TERMS_UNSUPPORTED", "DEBT_SETTLED", "DEBT_ALREADY_SETTLED", "DEBT_NOT_ACTIVE",
      "DEBT_OFFER_CHANGED", "DEBT_SETTLE_OPEN_INSTALLMENTS_MISMATCH", "DEBT_INSTALLMENT_ALREADY_PAID",
      "DEBT_EXCESS_APPLICATION_REQUIRED", "DEBT_ACCOUNT_REQUIRED", "DEBT_SCENARIO_INVALID",
    ]);
  });
  it("cada código tem texto próprio (não o genérico), exceto o inalcançável", () => {
    const params = { max: { amount: "48414.02", currency: "BRL" }, on: "2026-12-10", reason: "currency_mismatch", excess: { amount: "626.53", currency: "BRL" } };
    for (const code of C_ERROS_CODES) {
      const status = code === "ACCESS_DENIED" ? 403 : 422;
      const msg = code === "RATE_OUT_OF_RANGE" || code === "TERM_OUT_OF_RANGE" || code === "SCENARIO_DATE_IN_PAST" || code === "IMPLIED_RATE_NOT_FOUND"
        ? errorMessage(err("DEBT_TERMS_INVALID", { engine_code: code, max: "0.2" }), BRL)
        : errorMessage(err(code, params, status), BRL);
      expect(msg.text, code).toBeTruthy();
      if (code !== "DEBT_DIRECTION_NOT_AVAILABLE" && code !== "ACCESS_DENIED") expect(msg.text, code).not.toBe(GENERIC_SAVE_ERROR);
    }
  });
});

describe("C-Erros textos exatos", () => {
  it("PREPAYMENT_EXCEEDS_BALANCE (D48): data, máximo e “Quitar”; com a parcela de referência", () => {
    const max = { amount: "48414.02", currency: "BRL" };
    expect(errorMessage(err("PREPAYMENT_EXCEEDS_BALANCE", { max, on: "2026-12-10", after_installment_number: null }), BRL)).toMatchObject({
      text: "O extra é maior do que falta do valor emprestado em 10/12 (R$ 48.414,02). Para pagar tudo, use “Quitar”.",
      action: { kind: "settle", label: "Quitar" },
    });
    expect(errorMessage(err("PREPAYMENT_EXCEEDS_BALANCE", { max, on: "2026-12-10", after_installment_number: 13 }), BRL).text).toBe(
      "O extra é maior do que falta do valor emprestado em 10/12, depois da 13ª parcela (R$ 48.414,02). Para pagar tudo, use “Quitar”.",
    );
  });
  it("PREPAYMENT_EXCEEDS_BALANCE na marcação acima da parcela (A70)", () => {
    expect(errorMessage(err("PREPAYMENT_EXCEEDS_BALANCE", { max: "49403.17", on: "2026-12-05", after_installment_number: null }), { ...BRL, context: "markPaidExcess" }).text).toBe(
      "O que passou da parcela é maior do que falta do valor emprestado em 05/12 (R$ 49.403,17). Para pagar tudo, use “Quitar”.",
    );
  });
  it("motor dentro de DEBT_TERMS_INVALID / DEBT_SCENARIO_INVALID: o texto vem do engine_code", () => {
    expect(errorMessage(err("DEBT_TERMS_INVALID", { field: "rate", max: "0.2", engine_code: "RATE_OUT_OF_RANGE" }), BRL).text).toBe("Confira a taxa: de 0% a 20% ao mês.");
    expect(errorMessage(err("DEBT_TERMS_INVALID", { field: "number_of_payments", max: 600, engine_code: "TERM_OUT_OF_RANGE" }), BRL).text).toBe("Quantas parcelas: de 1 a 600.");
    expect(errorMessage(err("DEBT_SCENARIO_INVALID", { field: "on", reason: "past", engine_code: "SCENARIO_DATE_IN_PAST" }), BRL).text).toBe("Escolha hoje ou uma data futura.");
    expect(errorMessage(err("DEBT_SCENARIO_INVALID", { field: "on", reason: "past" }), BRL).text).toBe("Escolha hoje ou uma data futura.");
    expect(errorMessage(err("DEBT_SCENARIO_INVALID", { reason: "extras_with_settle_on" }), BRL).text).toBe("Use o extra ou a data de quitação, um de cada vez.");
    expect(errorMessage(err("DEBT_TERMS_INVALID", { engine_code: "IMPLIED_RATE_NOT_FOUND" }), BRL).text).toBe("Com esses números o Fincla não achou uma taxa. Confira o saldo e a parcela.");
  });
  it("data futura aponta para o Simular (Q9)", () => {
    expect(errorMessage(err("DEBT_MOVEMENT_DATE_IN_FUTURE", { today: "2026-12-05", simulate_path: "/debts/d-1?tab=simulate" }), BRL)).toMatchObject({
      text: "Para ver o efeito de um pagamento futuro, use Simular.",
      action: { kind: "simulate", label: "Simular ›", path: "/debts/d-1?tab=simulate" },
    });
  });
  it("DEBT_CALCULATION_UNAVAILABLE: dívida já indisponível → D79 e recarrega; escrita que deixaria indisponível → nada gravado", () => {
    expect(errorMessage(err("DEBT_CALCULATION_UNAVAILABLE", {}, 409), { ...BRL, calculationStatus: "unavailable" })).toMatchObject({
      text: "Indisponível enquanto a conta desta dívida não for refeita.", reload: true,
    });
    expect(errorMessage(err("DEBT_CALCULATION_UNAVAILABLE", {}, 409), { ...BRL, calculationStatus: "calculated" }).text).toBe(
      "Não deu para registrar: o Fincla não conseguiria refazer a conta dessa dívida com esse pagamento. Nada foi gravado.",
    );
    expect(errorMessage(err("DEBT_CALCULATION_UNAVAILABLE", {}, 409), { ...BRL, calculationStatus: "calculated", context: "markPaidExcess", openAmount: "1873.47" })).toMatchObject({
      text: "Agora o Fincla não consegue calcular o extra desta dívida. Marque só a parcela (R$ 1.873,47) e registre o extra depois.",
      action: { kind: "markInstallmentOnly", label: "Marcar só a parcela" },
    });
  });
  it("DEBT_SIMULATION_TIMEOUT: tentar de novo depois de retry_after_seconds", () => {
    expect(errorMessage(err("DEBT_SIMULATION_TIMEOUT", { retry_after_seconds: 2 }, 503), BRL)).toMatchObject({
      text: "A conta demorou demais. Tente de novo em instantes.", action: { kind: "retry", label: "Tentar de novo" }, retryAfterSeconds: 2,
    });
  });
  it("DEBT_ACCOUNT_INVALID por motivo", () => {
    expect(errorMessage(err("DEBT_ACCOUNT_INVALID", { reason: "currency_mismatch" }), { currency: "USD" }).text).toMatch(/^Escolha uma conta em .+\.$/);
    expect(errorMessage(err("DEBT_ACCOUNT_INVALID", { reason: "inactive" }), BRL).text).toBe("Essa conta está desativada.");
    expect(errorMessage(err("DEBT_ACCOUNT_INVALID", { reason: "not_found" }), BRL).text).toBe("Essa conta não existe mais.");
  });
  it("DEBT_BUSY e chave em voo: recarrega", () => {
    expect(errorMessage(err("DEBT_BUSY", {}, 409), BRL)).toMatchObject({ text: "Esta dívida mudou enquanto você editava. Confira e tente de novo.", reload: true });
    expect(errorMessage(err("IDEMPOTENCY_KEY_IN_FLIGHT", {}, 409), BRL).reload).toBe(true);
  });
  it("códigos do fim de C3", () => {
    const t = (code, params = {}) => errorMessage(err(code, params), BRL).text;
    expect(t("DEBT_TERMS_INSUFFICIENT")).toBe("Faltam dados para o Fincla calcular. Confira a taxa, o sistema e a parcela.");
    expect(t("DEBT_TERMS_UNSUPPORTED")).toBe("O Fincla ainda não calcula esse tipo de contrato. Cadastre pelo cadastro rápido.");
    expect(t("DEBT_SETTLED")).toBe("Esta dívida já foi quitada.");
    expect(t("DEBT_ALREADY_SETTLED")).toBe("Esta dívida já foi quitada.");
    expect(t("DEBT_NOT_ACTIVE")).toBe("Esta dívida não está ativa.");
    expect(t("DEBT_OFFER_CHANGED")).toBe("A taxa estimada mudou. Confira de novo.");
    expect(t("DEBT_SETTLE_OPEN_INSTALLMENTS_MISMATCH")).toBe("As parcelas em aberto mudaram. Confira de novo.");
    expect(t("DEBT_INSTALLMENT_ALREADY_PAID")).toBe("Esta parcela já está paga.");
    expect(t("DEBT_EXCESS_APPLICATION_REQUIRED", { excess: { amount: "626.53", currency: "BRL" } })).toBe("Escolha o que você fez no banco com os R$ 626,53 a mais.");
    expect(t("DEBT_ACCOUNT_REQUIRED")).toBe("Escolha de qual conta saiu.");
    expect(t("DEBT_HAS_LINKED_PAYMENTS")).toBe("Esta dívida tem pagamentos registrados. Para tirá-la da lista, arquive.");
  });
  it("403 vai para a tela de acesso perdido", () => {
    expect(errorMessage(err("ACCESS_DENIED", {}, 403), BRL).forbidden).toBe(true);
  });
  it("desconhecido, rede e corpo sem detalhe: “Não foi possível salvar. Tente de novo.”", () => {
    expect(GENERIC_SAVE_ERROR).toBe("Não foi possível salvar. Tente de novo.");
    expect(errorMessage(err("SOMETHING_NEW"), BRL).text).toBe(GENERIC_SAVE_ERROR);
    expect(errorMessage(new Error("Network Error"), BRL).text).toBe(GENERIC_SAVE_ERROR);
    expect(errorMessage(null, BRL).text).toBe(GENERIC_SAVE_ERROR);
  });
  it("aceita o corpo `{detail}` e o próprio `detail` (fixtures do BE)", () => {
    expect(errorMessage({ detail: { error: "DEBT_NOT_ACTIVE", params: {} } }, BRL).text).toBe("Esta dívida não está ativa.");
    expect(errorMessage({ error: "DEBT_NOT_ACTIVE", params: {} }, BRL).text).toBe("Esta dívida não está ativa.");
  });
});

describe("DEBT_TERMS_INVALID sem engine_code: o texto vem de params.field", () => {
  const terms = (params) => errorMessage(err("DEBT_TERMS_INVALID", params), BRL);
  it("number_of_payments com max", () => {
    expect(terms({ field: "number_of_payments", max: 480 }).text).toBe("Quantas parcelas: de 1 a 480.");
  });
  it("rate com max: de 0% a max×100% ao mês", () => {
    expect(terms({ field: "rate", max: "0.2" }).text).toBe("Confira a taxa: de 0% a 20% ao mês.");
  });
  it("rate com min: de min% a 20% ao mês (pt-BR)", () => {
    expect(terms({ field: "rate", min: "0.0001" }).text).toBe("Confira a taxa: de 0,01% a 20% ao mês.");
  });
  it("campo desconhecido ou sem limite cai no texto genérico, nunca em “null”", () => {
    for (const params of [{ field: "name" }, { field: "rate" }, { field: "number_of_payments" }, {}]) {
      expect(terms(params).text, JSON.stringify(params)).toBe(GENERIC_SAVE_ERROR);
    }
  });
  it("com engine_code, o engine_code continua mandando", () => {
    expect(terms({ engine_code: "TERM_OUT_OF_RANGE", field: "rate", max: 360 }).text).toBe("Quantas parcelas: de 1 a 360.");
  });
});

describe("notFound só para a dívida (DEBT_NOT_FOUND ou 404 sem código)", () => {
  const notFoundOf = (code, status = 404) => errorMessage(err(code, {}, status), BRL);
  it("DEBT_NOT_FOUND e 404 sem código levam à página de não encontrada", () => {
    expect(notFoundOf("DEBT_NOT_FOUND")).toMatchObject({ notFound: true });
    expect(errorMessage({ response: { status: 404, data: {} } })).toMatchObject({ notFound: true });
  });
  it.each([
    ["DEBT_INSTALLMENT_NOT_FOUND", "Essa parcela não existe mais."],
    ["DEBT_PAYMENT_NOT_FOUND", "Esse pagamento já foi desfeito ou não existe mais."],
    ["SERIES_NOT_FOUND", "Essa recorrência não existe mais."],
  ])("%s é mensagem inline, sem notFound", (code, text) => {
    const msg = notFoundOf(code);
    expect(msg.text).toBe(text);
    expect(msg.notFound).toBeUndefined();
  });
  it("404 com código desconhecido: texto genérico, sem notFound", () => {
    const msg = notFoundOf("SOMETHING_ELSE_NOT_FOUND");
    expect(msg.text).toBe(GENERIC_SAVE_ERROR);
    expect(msg.notFound).toBeUndefined();
  });
});

describe("PAYMENT_MISMATCH com dinheiro faltando", () => {
  it("sem moeda (nem no valor nem no contexto) ou sem um dos valores: sem aviso, nunca “(null)”", () => {
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { informed: "1875.60", calculated: "1873.47" } }, {})).toBeNull();
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { informed: "1875.60" } }, BRL)).toBeNull();
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { calculated: "1873.47" } }, BRL)).toBeNull();
    expect(warningLines({ code: "PAYMENT_MISMATCH", params: { informed: { amount: "1875.60", currency: "BRL" }, calculated: { amount: "x", currency: "BRL" } } }, BRL)).toBeNull();
  });
});

describe("DEBT_FIELD_INVALID (E22 settled_on)", () => {
  it("payment_after: mensagem inline, sem reload nem notFound", () => {
    const msg = errorMessage(err("DEBT_FIELD_INVALID", { field: "settled_on", reason: "payment_after" }), BRL);
    expect(msg.text).toBe("Há um pagamento registrado depois dessa data. Escolha uma data igual ou posterior a ele.");
    expect(msg.reload).toBeUndefined();
    expect(msg.notFound).toBeUndefined();
  });
  it("outro campo ou motivo cai no texto genérico", () => {
    for (const params of [{ field: "settled_on", reason: "future" }, { field: "name", reason: "payment_after" }, {}]) {
      expect(errorMessage(err("DEBT_FIELD_INVALID", params), BRL).text).toBe(GENERIC_SAVE_ERROR);
    }
  });
});


describe("cheque especial: saldo velho demais", () => {
  it("422 DEBT_FIELD_INVALID balance_as_of too_old vira a frase do campo", () => {
    const text = errorMessage({ response: { status: 422, data: { detail: { error: "DEBT_FIELD_INVALID", params: { field: "balance_as_of", reason: "too_old" } } } } }).text;
    expect(text).toBe("Use um saldo dos últimos 2 anos");
  });
});
