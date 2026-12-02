import { describe, expect, it } from "vitest";

import { CARD_TABS, cardHomeTarget, cardTabFromPathname, cardTabPath } from "../cardNav.js";

const id = "00000000-0000-4000-8000-000000000007";

describe("cardNav: abas do cartão", () => {
  it("cada aba é uma rota: Faturas, Extrato, Compromissos, nessa ordem", () => {
    expect(CARD_TABS).toEqual(["invoices", "ledger", "commitments"]);
    expect(cardTabPath(id, "invoices", { year: 2026, month: 11 })).toBe(`/cards/${id}/invoices/2026/11`);
    expect(cardTabPath(id, "ledger")).toBe(`/cards/${id}/transactions`);
    expect(cardTabPath(id, "commitments")).toBe(`/cards/${id}/commitments`);
  });

  it("Faturas sem fatura escolhida não inventa mês: devolve null", () => {
    expect(cardTabPath(id, "invoices")).toBeNull();
    expect(cardTabPath(id, "invoices", { year: 2026 })).toBeNull();
    expect(cardTabPath(id, "outra")).toBeNull();
  });

  it("lê a aba pelo caminho", () => {
    expect(cardTabFromPathname(`/cards/${id}/invoices/2026/11`)).toBe("invoices");
    expect(cardTabFromPathname(`/cards/${id}/transactions`)).toBe("ledger");
    expect(cardTabFromPathname(`/cards/${id}/commitments`)).toBe("commitments");
    expect(cardTabFromPathname("/cards")).toBeNull();
    expect(cardTabFromPathname(`/cards/${id}/reconcile`)).toBeNull();
    expect(cardTabFromPathname(`/cards/${id}/invoices/2026/11/transactions`)).toBeNull();
  });

  it("Voltar leva à tela inicial com o cartão escolhido (/cards?card=)", () => {
    expect(cardHomeTarget(id)).toEqual({ to: "/cards", search: { card: id } });
  });
});
