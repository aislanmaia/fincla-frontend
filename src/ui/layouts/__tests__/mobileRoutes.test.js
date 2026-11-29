import { describe, expect, it } from "vitest";

import { mobileTopConfig, mobileTopMode } from "../mobileRoutes.js";
import { cardHubTarget } from "../../routing/cardNav.js";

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
    ["/profile/account", "Perfil"],
  ])("%s is a main screen titled %s (large title, compact on scroll)", (path, title) => {
    expect(mobileTopConfig(path)).toEqual({ kind: "main", title });
  });

  it("a card screen is an inner screen whose back button names the screen above", () => {
    expect(mobileTopConfig("/cards/c1/transactions")).toMatchObject({ kind: "inner", back: { label: "Cartões", ...cardHubTarget("c1") } });
    expect(mobileTopConfig("/cards/c1/commitments")).toMatchObject({ kind: "inner", back: { label: "Cartões", ...cardHubTarget("c1") } });
    expect(mobileTopConfig("/cards/c1/reconcile")).toMatchObject({ kind: "inner", title: "Conciliar fatura" });
  });

  it("the hub target selects the card (view=new&card=<id>), same as the screens' own back", () => {
    expect(cardHubTarget("c9")).toEqual({ to: "/cards", search: { view: "new", card: "c9" } });
  });

  it("the invoice's own transactions go back to the invoice", () => {
    expect(mobileTopConfig("/cards/c1/invoices/2026/11/transactions")).toMatchObject({
      kind: "inner",
      title: "Lançamentos da fatura",
      back: { label: "Fatura", to: "/cards/c1/invoices/2026/11" },
    });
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
