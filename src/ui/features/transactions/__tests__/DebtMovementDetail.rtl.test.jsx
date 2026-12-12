/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DebtMovementDetail } from "../DebtMovementDetail.jsx";

afterEach(cleanup);

const NB = " ";
const money = (amount) => ({ amount, currency: "BRL" });
const settlement = {
  id: "m1", kind: "settlement", label: "Abatimento de dívida", occurred_on: "2026-12-05",
  signed_amount: money("-50010.00"), amount: money("50010.00"), principal_amount: money("49403.17"),
  cost_amount: money("606.83"), interest_forgone: money("17434.68"),
  account: { id: "a", name: "Conta principal" },
  debt: { id: "debt-car", name: "Financiamento do carro", status: "settled", product_type: "vehicle_loan" },
  description: "Quitação do Financiamento do carro",
};
const received = {
  id: "m2", kind: "disbursement", label: "Empréstimo recebido", occurred_on: "2026-11-05",
  signed_amount: money("20000.00"), amount: money("20000.00"), principal_amount: money("20000.00"), cost_amount: null, interest_forgone: null,
  account: { id: "a", name: "Conta principal" },
  debt: { id: "debt-b", name: "Empréstimo Banco B", status: "active", product_type: "personal_loan" },
  description: "Empréstimo Banco B",
};
const prepayment = { ...settlement, kind: "prepayment", interest_forgone: null, description: "Pagamento extra · Financiamento do carro",
  principal_amount: money("10000.00"), signed_amount: money("-10300.00"), cost_amount: money("300.00") };

const text = (c) => c.textContent;

describe("TX19 quitação", () => {
  it("título, data · conta, valor, etiqueta e as três linhas do golden de dezembro", () => {
    const { container } = render(<DebtMovementDetail movement={settlement} onClose={vi.fn()} onOpenDebt={vi.fn()} />);
    const t = text(container);
    expect(container.querySelector('[data-spec="TX19"]')).not.toBeNull();
    expect(t).toContain("Quitação do Financiamento do carro");
    expect(t).toContain("05/12/2026 · Conta principal");
    expect(t).toContain(`−R$${NB}50.010,00`);
    expect(t).toContain("Abatimento de dívida");
    expect(t).toContain(`Abateu a dívida`); expect(t).toContain(`R$${NB}49.403,17`);
    expect(t).toContain("Juros do período (gasto, em Financiamentos e dívidas)"); expect(t).toContain(`R$${NB}606,83`);
    expect(t).toContain("Juros que deixou de pagar"); expect(t).toContain(`R$${NB}17.434,68`);
    expect(t).toContain("Ver Financiamento do carro ›");
    expect(t).toContain("Só leitura aqui; editar ou desfazer é na dívida.");
  });

  it("celular: “Juros do período” e a nota “gasto, em Financiamentos e dívidas” em linhas separadas", () => {
    const { container } = render(<DebtMovementDetail movement={settlement} isMobile />);
    expect(text(container)).not.toContain("Juros do período (gasto");
    expect(text(container)).toContain("Juros do período");
    expect(text(container)).toContain("gasto, em Financiamentos e dívidas");
  });

  it("Ver {dívida} › abre a dívida e ✕ fecha", () => {
    const onOpenDebt = vi.fn(); const onClose = vi.fn();
    render(<DebtMovementDetail movement={settlement} onOpenDebt={onOpenDebt} onClose={onClose} />);
    fireEvent.click(screen.getByText("Ver Financiamento do carro ›"));
    expect(onOpenDebt).toHaveBeenCalledWith("debt-car");
    fireEvent.click(screen.getByLabelText("Fechar"));
    expect(onClose).toHaveBeenCalled();
  });

  it("juros que deixou de pagar ausente: a linha não aparece (nunca R$ 0,00)", () => {
    const { container } = render(<DebtMovementDetail movement={{ ...settlement, interest_forgone: null }} />);
    expect(text(container)).not.toContain("deixou de pagar");
  });
});

describe("TX20 pagamento extra", () => {
  it("título “Pagamento extra do {nome}” e multa em gasto", () => {
    const { container } = render(<DebtMovementDetail movement={prepayment} />);
    expect(container.querySelector('[data-spec="TX20"]')).not.toBeNull();
    expect(text(container)).toContain("Pagamento extra do Financiamento do carro");
    expect(text(container)).toContain("Multa ou tarifa (gasto)");
    expect(text(container)).toContain(`R$${NB}300,00`);
  });
  it("multa não informada não vira R$ 0,00", () => {
    const { container } = render(<DebtMovementDetail movement={{ ...prepayment, cost_amount: null }} />);
    expect(text(container)).toContain("Multa ou tarifa");
    expect(text(container)).toContain("não informada");
    expect(text(container)).not.toContain(`R$${NB}0,00`);
  });
});

describe("TX21 empréstimo recebido (golden de novembro)", () => {
  it("+R$ 20.000,00 e a frase positiva, sem negação (P21)", () => {
    const { container } = render(<DebtMovementDetail movement={received} onOpenDebt={vi.fn()} />);
    const t = text(container);
    expect(container.querySelector('[data-spec="TX21"]')).not.toBeNull();
    expect(t).toContain("Empréstimo Banco B");
    expect(t).toContain("05/11/2026 · Conta principal");
    expect(t).toContain(`+R$${NB}20.000,00`);
    expect(t).toContain("Entra no saldo da Conta principal. Fica fora de Receitas e do Resultado do mês.");
    expect(t).not.toMatch(/não é (gasto|receita)/i);
  });
});

describe("estados (B7 §5)", () => {
  it("erro: mensagem e “Tentar de novo”", () => {
    const onRetry = vi.fn();
    render(<DebtMovementDetail movement={null} error onRetry={onRetry} />);
    expect(screen.getByText("Não foi possível abrir esta movimentação.")).toBeTruthy();
    fireEvent.click(screen.getByText("Tentar de novo"));
    expect(onRetry).toHaveBeenCalled();
  });
  it("carregando: esqueleto, sem valor", () => {
    const { container } = render(<DebtMovementDetail movement={null} loading />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});

describe("TX20 pagamento do cheque especial: a divisão vem de `revolving_split`", () => {
  const od = (split, over = {}) => ({
    ...settlement, kind: "prepayment", interest_forgone: null, description: "Pagamento · Cheque especial",
    principal_amount: money("300.00"), amount: money("300.00"), signed_amount: money("-300.00"), cost_amount: null,
    revolving_split: split, debt: { id: "d-od", name: "Cheque especial", status: "active", product_type: "overdraft" }, ...over,
  });
  it("mostra juros e o que abateu o saldo; nunca “Abateu a dívida” com o valor aplicado, nem “Multa ou tarifa”", () => {
    const { container } = render(<DebtMovementDetail movement={od({ interest: money("66.24"), principal: money("233.76"), pending: money("0.00") })} />);
    const t = text(container);
    expect(t).toContain("Pagamento do Cheque especial");
    expect(t).toContain("Juros"); expect(t).toContain(`R$${NB}66,24`);
    expect(t).toContain("Abateu o saldo"); expect(t).toContain(`R$${NB}233,76`);
    expect(t).not.toMatch(/Abateu a dívida|Multa ou tarifa|Pagamento extra/);
  });
  it("principal 0: só os juros e “O saldo não diminuiu.”", () => {
    const { container } = render(<DebtMovementDetail movement={od({ interest: money("50.00"), principal: money("0.00"), pending: money("0.00") })} />);
    const t = text(container);
    expect(t).toContain(`R$${NB}50,00`); expect(t).toContain("O saldo não diminuiu");
    expect(t).not.toContain("Abateu o saldo");
  });
  it("pending > 0: linha “Guardado para a próxima cobrança”; com juros 0 não escreve R$ 0,00 de juros", () => {
    const { container } = render(<DebtMovementDetail movement={od({ interest: money("0.00"), principal: money("1000.00"), pending: money("39.22") })} />);
    const t = text(container);
    expect(t).toContain("Guardado para a próxima cobrança"); expect(t).toContain(`R$${NB}39,22`);
    expect(t).toContain("Abateu o saldo"); expect(t).toContain(`R$${NB}1.000,00`);
    expect(t).not.toMatch(/Juros\s*R\$.0,00/);
  });
  it("pending 0: sem a linha", () => {
    const { container } = render(<DebtMovementDetail movement={od({ interest: money("39.22"), principal: money("1000.00"), pending: money("0.00") })} />);
    expect(text(container)).not.toContain("Guardado");
  });
  it("sem divisão: só o valor pago, sem inventar abatimento", () => {
    const { container } = render(<DebtMovementDetail movement={od(null)} />);
    const t = text(container);
    expect(t).toContain("Valor pago"); expect(t).toContain(`R$${NB}300,00`);
    expect(t).not.toMatch(/Abateu|Multa|Juros/);
  });
});

describe("TX19 quitação do cheque especial", () => {
  const od = (paid, cost) => ({ ...settlement, label: "Pagamento de dívida · Cheque especial", amount: money(paid), signed_amount: money(`-${paid}`), principal_amount: money(paid), cost_amount: money(cost), interest_forgone: null, debt: { id: "d-od", name: "Cheque especial", status: "settled", product_type: "overdraft" } });
  it("pagamento exato: “Quitou o saldo”, sem juros, sem excedente, sem “Abateu a dívida”", () => {
    const t = text(render(<DebtMovementDetail movement={od("1066.24", "0.00")} />).container);
    expect(t).toContain("Quitou o saldo"); expect(t).toContain(`R$${NB}1.066,24`);
    expect(t).not.toMatch(/Abateu a dívida|Juros|além do saldo|R\$.0,00/);
  });
  it("pagamento a mais: mostra “R$ Y além do saldo calculado”, nunca como juros", () => {
    const t = text(render(<DebtMovementDetail movement={od("1100.00", "33.76")} />).container);
    expect(t).toContain("Quitou o saldo"); expect(t).toContain(`R$${NB}1.066,24`);
    expect(t).toContain("além do saldo calculado"); expect(t).toContain(`R$${NB}33,76`);
    expect(t).not.toMatch(/Abateu a dívida|Juros|gasto/);
  });
  it("outras dívidas: juros 0,00 não vira linha", () => {
    const t = text(render(<DebtMovementDetail movement={{ ...settlement, cost_amount: money("0.00") }} />).container);
    expect(t).not.toContain("Juros do período");
    expect(t).toContain("Abateu a dívida");
  });
});
