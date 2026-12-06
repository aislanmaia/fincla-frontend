import { describe, expect, it } from "vitest";

import { mobileTopConfig, mobileTopMode } from "../mobileRoutes.js";
import { cardHomeTarget } from "../../routing/cardNav.js";

describe("mobileTopConfig (what the phone top shows per route)", () => {
  it.each([
    ["/dashboard", "Início"],
    ["/", "Início"],
    ["/transactions", "Transações"],
    ["/transactions/abc", "Transações"],
    ["/planning/budgets", "Planejar"],
    ["/recurring", "Recorrências"],
    ["/rhythm", "Ritmo de gastos"],
    ["/accounts", "Contas"],
    ["/cards", "Cartões"],
    ["/reports", "Relatórios"],
    ["/profile/account", "Meu Perfil"],
  ])("%s is a main screen titled %s (large title, compact on scroll)", (path, title) => {
    expect(mobileTopConfig(path)).toEqual({ kind: "main", title });
  });

  it("a card screen is an inner screen whose back button names the screen above", () => {
    expect(mobileTopConfig("/cards/c1/transactions")).toMatchObject({ kind: "inner", back: { label: "Cartões", ...cardHomeTarget("c1") } });
    expect(mobileTopConfig("/cards/c1/commitments")).toMatchObject({ kind: "inner", back: { label: "Cartões", ...cardHomeTarget("c1") } });
    expect(mobileTopConfig("/cards/c1/reconcile")).toMatchObject({ kind: "inner", title: "Conciliar fatura" });
  });

  it("'‹ Cartões' leva à tela inicial com o cartão escolhido: /cards?card=<id> (SPEC §6 Voltar)", () => {
    expect(mobileTopConfig("/cards/c9/commitments").back).toEqual({ label: "Cartões", to: "/cards", search: { card: "c9" } });
    expect(mobileTopConfig("/cards/c9/invoices/2026/11").back).toEqual({ label: "Cartões", to: "/cards", search: { card: "c9" } });
  });

  it("a fatura é uma tela de dentro; a rota por fatura do Extrato saiu e não tem mais título próprio", () => {
    expect(mobileTopConfig("/cards/c1/invoices/2026/11/transactions").title).not.toBe("Lançamentos da fatura");
    expect(mobileTopConfig("/cards/c1/invoices/2026/11")).toMatchObject({ kind: "inner", title: "Fatura", back: { label: "Cartões", to: "/cards" } });
  });

  it("resuming an import is still the reconcile screen; only /undo is the undo screen", () => {
    expect(mobileTopConfig("/cards/c1/reconcile/imp9")).toMatchObject({ title: "Conciliar fatura" });
    expect(mobileTopConfig("/cards/c1/reconcile/imp9/undo")).toMatchObject({ title: "Desfazer importação" });
    expect(mobileTopConfig("/accounts/a1/reconcile/imp9")).toMatchObject({ title: "Conciliar extrato" });
    expect(mobileTopConfig("/accounts/a1/reconcile/imp9/undo")).toMatchObject({ title: "Desfazer importação" });
  });

  it("an account reconciliation is an inner screen", () => {
    expect(mobileTopConfig("/accounts/a1/reconcile")).toMatchObject({ kind: "inner", title: "Conciliar extrato", back: { label: "Contas", to: "/accounts" } });
  });
});

describe("mobileTopMode (the space the shell reserves above the content)", () => {
  it("a main screen reserves only the safe area (large title), even if it scrolls by itself or is selecting", () => {
    expect(mobileTopMode({ kind: "main" })).toBe("large");
  });
  it("an inner screen has the compact bar always visible, so it reserves the bar too", () => {
    expect(mobileTopMode({ kind: "inner" })).toBe("compact");
  });
});

describe("profile on the phone", () => {
  it.each(["/profile/account", "/profile/organization", "/profile/integrations", "/profile/billing", "/profile/security"])("%s is a main screen: large title 'Meu Perfil' that collapses into the 44px bar", (path) => {
    expect(mobileTopConfig(path)).toEqual({ kind: "main", title: "Meu Perfil" });
    expect(mobileTopMode(mobileTopConfig(path))).toBe("large");
  });
});
