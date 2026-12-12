// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import split from "../../../../../api/__fixtures__/debt_paid_split.example.json";

const api = vi.hoisted(() => ({ getDebtPaidSplit: vi.fn() }));
vi.mock("../../../../../api/debts", async (orig) => ({ ...(await orig()), ...api }));

import { clearRequestMemory } from "../../../cards/model/hooks/requestKey.js";
import { DebtPaidSplitCard } from "../DebtPaidSplitCard.jsx";
import { paidSplitView } from "../paidSplitModel.js";

const clone = (x) => JSON.parse(JSON.stringify(x));
const brl = (amount) => ({ amount, currency: "BRL" });
const agg = (total, by = total ? [total] : []) => ({ total, by_currency: by, consolidation: { target_currency: "BRL", rates: [], unavailable: null } });
const EMPTY = { period: split.period, interest: agg(null), principal: agg(null), fees: agg(null), total_paid: agg(null), by_debt: [], excluded: [] };

const mount = (props = {}) => render(<DebtPaidSplitCard organizationId="org-1" start="2025-12-01" end="2027-01-31" {...props} />);

beforeEach(() => {
  clearRequestMemory();
  api.getDebtPaidSplit.mockResolvedValue(clone(split));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); clearRequestMemory(); });

describe("card Dívidas no período", () => {
  it("diz a frase, desenha a legenda (cor · nome · valor) e avisa o que ficou sem divisão", async () => {
    mount();
    const sentence = await screen.findByTestId("debt-paid-split-sentence");
    expect(sentence.textContent).toBe("Você pagou R$ 5.620,41 em dívidas: R$ 3.178,81 de juros · R$ 2.441,60 abateram a dívida");
    const bar = screen.getByRole("group", { name: /Juros e abatimento no período/ });
    expect(bar.querySelectorAll("[data-segment]")).toHaveLength(2);
    const legend = within(bar.parentElement).getAllByRole("listitem");
    expect(legend.map((li) => li.textContent.replace(/\s/g, " "))).toEqual(["Juros R$ 3.178,81", "Abateram a dívida R$ 2.441,60"]);
    expect(legend.every((li) => li.querySelector("[data-swatch]"))).toBe(true);
    expect(screen.getByTestId("debt-paid-split-excluded").textContent).toBe("Parte dos pagamentos sem divisão conhecida (1)");
    expect(api.getDebtPaidSplit).toHaveBeenCalledWith("org-1", { start: "2025-12-01", end: "2027-01-31" });
  });

  it("sem pagamento em dívida no período o card some: nunca R$ 0", async () => {
    api.getDebtPaidSplit.mockResolvedValue(clone(EMPTY));
    const { container } = mount();
    await vi.waitFor(() => expect(api.getDebtPaidSplit).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe("");
    expect(screen.queryByText(/R\$ 0/)).toBeNull();
  });

  it("erro de leitura: o card some, sem quebrar a tela", async () => {
    api.getDebtPaidSplit.mockRejectedValue(new Error("boom"));
    const { container } = mount();
    await vi.waitFor(() => expect(api.getDebtPaidSplit).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe("");
  });

  it("só pagamentos sem divisão: “—” no lugar dos valores e a linha de aviso", async () => {
    api.getDebtPaidSplit.mockResolvedValue({ ...clone(EMPTY), excluded: [{ debt_id: "d1", name: "Pessoal", reason: "split_unknown" }, { debt_id: "d2", name: "Carro", reason: "split_unknown" }] });
    mount();
    expect((await screen.findByTestId("debt-paid-split-sentence")).textContent).toBe("Você pagou — em dívidas: — de juros · — abateram a dívida");
    expect(screen.getByTestId("debt-paid-split-excluded").textContent).toBe("Parte dos pagamentos sem divisão conhecida (2)");
    expect(screen.queryByRole("group", { name: /Juros e abatimento/ })).toBeNull();
  });

  it("duas moedas sem cotação: a frase traz cada moeda em separado, nunca “—” sobre valor conhecido", async () => {
    const two = clone(split);
    const usd = (amount) => ({ amount, currency: "USD" });
    two.total_paid = agg(null, [brl("5620.41"), usd("100.00")]);
    two.interest = agg(null, [brl("3178.81"), usd("5.00")]);
    two.principal = agg(null, [brl("2441.60"), usd("95.00")]);
    two.excluded = [];
    api.getDebtPaidSplit.mockResolvedValue(two);
    mount();
    const sentence = await screen.findByTestId("debt-paid-split-sentence");
    expect(sentence.textContent.replace(/\s/g, " ")).toBe("Você pagou R$ 5.620,41 + US$ 100,00 em dívidas: R$ 3.178,81 + US$ 5,00 de juros · R$ 2.441,60 + US$ 95,00 abateram a dívida");
    expect(sentence.textContent).not.toContain("—");
    expect(screen.getAllByRole("group", { name: /Juros e abatimento no período/ })).toHaveLength(2); // uma barra por moeda
    expect(screen.queryByTestId("debt-paid-split-excluded")).toBeNull();
  });

  it("uma só moeda estrangeira sem cotação: o valor aparece na moeda dela", async () => {
    const usd = (amount) => ({ amount, currency: "USD" });
    api.getDebtPaidSplit.mockResolvedValue({ ...clone(EMPTY), interest: agg(null, [usd("5.00")]), principal: agg(null, [usd("95.00")]), total_paid: agg(null, [usd("100.00")]), by_debt: [{ debt_id: "u" }] });
    mount();
    const sentence = await screen.findByTestId("debt-paid-split-sentence");
    expect(sentence.textContent.replace(/\s/g, " ")).toBe("Você pagou US$ 100,00 em dívidas: US$ 5,00 de juros · US$ 95,00 abateram a dívida");
  });

  it("tarifas conhecidas entram na frase para ela fechar com o total", async () => {
    api.getDebtPaidSplit.mockResolvedValue({ ...clone(split), fees: agg(brl("12.00")), total_paid: agg(brl("5632.41")) });
    mount();
    expect((await screen.findByTestId("debt-paid-split-sentence")).textContent).toBe("Você pagou R$ 5.632,41 em dívidas: R$ 3.178,81 de juros · R$ 2.441,60 abateram a dívida · R$ 12,00 de tarifas");
  });

  it("tarifas conhecidas viram a terceira parte da legenda", () => {
    const view = paidSplitView({ ...clone(split), fees: agg(brl("12.00")) });
    expect(view.parts.map((p) => p.label)).toEqual(["Juros", "Abateram a dívida", "Tarifas"]);
    expect(view.fees).toBe("R$ 12,00");
  });

  it("no relatório do consultor a frase fala do cliente", async () => {
    mount({ subject: "Camila" });
    expect((await screen.findByTestId("debt-paid-split-sentence")).textContent).toMatch(/^Camila pagou R\$ 5\.620,41 em dívidas/);
  });

  it("sem período ou desligado, nada é pedido", () => {
    mount({ start: null });
    mount({ enabled: false });
    expect(api.getDebtPaidSplit).not.toHaveBeenCalled();
  });
});
