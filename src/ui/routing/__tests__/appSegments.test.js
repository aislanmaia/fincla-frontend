import { describe, expect, it } from "vitest";
import {
  AUTH_ROUTE_SEGMENTS,
  finclaMainOutletRemountKey,
  firstPathSegment,
  isAuthRouteSegment,
} from "../appSegments.js";

describe("appSegments", () => {
  it("lista segmentos autenticados em inglês", () => {
    expect(AUTH_ROUTE_SEGMENTS).toContain("dashboard");
    expect(AUTH_ROUTE_SEGMENTS).toContain("rhythm");
    expect(AUTH_ROUTE_SEGMENTS).toContain("transactions");
    expect(AUTH_ROUTE_SEGMENTS).toContain("accounts");
  });

  it("firstPathSegment extrai o primeiro segmento", () => {
    expect(firstPathSegment("/dashboard")).toBe("dashboard");
    expect(firstPathSegment("/transactions/foo")).toBe("transactions");
    expect(firstPathSegment("/")).toBe("");
    expect(firstPathSegment("")).toBe("");
  });

  it("isAuthRouteSegment reconhece apenas rotas conhecidas", () => {
    expect(isAuthRouteSegment("dashboard")).toBe(true);
    expect(isAuthRouteSegment("rhythm")).toBe(true);
    expect(isAuthRouteSegment("typo")).toBe(false);
  });

  it("finclaMainOutletRemountKey mantém a mesma chave na lista e no detalhe de transação", () => {
    expect(finclaMainOutletRemountKey("/transactions")).toBe("/transactions");
    expect(finclaMainOutletRemountKey("/transactions/abc-uuid")).toBe(
      "/transactions",
    );
    expect(finclaMainOutletRemountKey("/transactions/123")).toBe(
      "/transactions",
    );
  });

  it("finclaMainOutletRemountKey usa pathname normalizado fora de transações", () => {
    expect(finclaMainOutletRemountKey("/dashboard")).toBe("/dashboard");
    expect(finclaMainOutletRemountKey("/rhythm")).toBe("/rhythm");
  });

  it("finclaMainOutletRemountKey não remonta ao trocar de fatura no mesmo cartão", () => {
    expect(finclaMainOutletRemountKey("/cards/7/invoices/2026/9")).toBe(
      finclaMainOutletRemountKey("/cards/7/invoices/2026/10"),
    );
    expect(finclaMainOutletRemountKey("/cards/7/invoices/2026/9")).not.toBe(
      finclaMainOutletRemountKey("/cards/8/invoices/2026/9"),
    );
    expect(finclaMainOutletRemountKey("/cards")).toBe("/cards");
  });

  it("a moldura do cartão fica montada ao trocar de aba: as 3 abas do mesmo cartão têm a mesma chave", () => {
    const k = finclaMainOutletRemountKey;
    const a = "00000000-0000-4000-8000-000000000007";
    const b = "00000000-0000-4000-8000-000000000008";
    expect(k(`/cards/${a}/invoices/2026/9`)).toBe(k(`/cards/${a}/transactions`));
    expect(k(`/cards/${a}/transactions`)).toBe(k(`/cards/${a}/commitments`));
    expect(k(`/cards/${a}/commitments/`)).toBe(k(`/cards/${a}/invoices/2026/10`));
    expect(k(`/cards/${a}/commitments`)).not.toBe(k(`/cards/${b}/commitments`));
    expect(k(`/cards/${a}/transactions`)).not.toBe(k(`/cards/${b}/invoices/2026/9`));
  });

  it("a conferência da fatura não entra na chave das abas", () => {
    const a = "00000000-0000-4000-8000-000000000007";
    expect(finclaMainOutletRemountKey(`/cards/${a}/reconcile`)).not.toBe(finclaMainOutletRemountKey(`/cards/${a}/transactions`));
  });

  it("finclaMainOutletRemountKey mantém a lista de dívidas montada ao abrir cadastro rápido ou completo", () => {
    expect(finclaMainOutletRemountKey("/debts")).toBe("/debts");
    expect(finclaMainOutletRemountKey("/debts/new/quick")).toBe("/debts");
    expect(finclaMainOutletRemountKey("/debts/new/complete")).toBe("/debts");
    expect(finclaMainOutletRemountKey("/debts/abc")).toBe("/debts/abc");
  });
});
