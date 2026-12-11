/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import {
  capturePostLoginRedirectFromLocation,
  clearPostLoginRedirect,
  consumePostLoginNavigateArgs,
  isReturnableFinclaPathname,
} from "../postLoginRedirect.js";

const KEY = "fincla_post_login_return";

afterEach(() => {
  sessionStorage.clear();
});

describe("isReturnableFinclaPathname", () => {
  it("aceita segmentos autenticados de primeiro nível", () => {
    expect(isReturnableFinclaPathname("/dashboard")).toBe(true);
    expect(isReturnableFinclaPathname("/transactions")).toBe(true);
  });

  it("aceita /transactions/:id com UUID ou id numérico", () => {
    expect(
      isReturnableFinclaPathname(
        "/transactions/550e8400-e29b-41d4-a716-446655440000",
      ),
    ).toBe(true);
    expect(isReturnableFinclaPathname("/transactions/42")).toBe(true);
    expect(isReturnableFinclaPathname("/transactions/not-a-uuid")).toBe(
      false,
    );
  });

  it("aceita /profile e abas válidas", () => {
    expect(isReturnableFinclaPathname("/profile")).toBe(true);
    expect(isReturnableFinclaPathname("/profile/account")).toBe(true);
  });

  it("aceita só /oauth/consent entre as rotas de /oauth", () => {
    expect(isReturnableFinclaPathname("/oauth/consent")).toBe(true);
    expect(isReturnableFinclaPathname("/oauth/authorize")).toBe(false);
    expect(isReturnableFinclaPathname("/oauth/consent/extra")).toBe(false);
  });

  it("aceita links fundos que chegam de fora do app (fatura, aba do cartão, planejamento, conciliação, consultor)", () => {
    const card = "550e8400-e29b-41d4-a716-446655440000";
    for (const p of [
      `/cards/${card}/invoices/2026/11`,
      `/cards/${card}/transactions`,
      `/cards/${card}/commitments`,
      `/cards/${card}/reconcile`,
      `/cards/${card}/reconcile/abc-123`,
      `/cards/${card}/reconcile/abc-123/undo`,
      "/planning/goals",
      "/accounts/42/reconcile",
      "/accounts/42/reconcile/7/undo",
      "/consultant",
      "/consultant/clients",
      "/consultant/clients/9",
      "/consultant/copiloto",
    ]) {
      expect(isReturnableFinclaPathname(p), p).toBe(true);
    }
  });

  it("rejeita formatos fundos que nenhuma rota aceita", () => {
    const card = "550e8400-e29b-41d4-a716-446655440000";
    for (const p of [
      "/cards/not-a-card/transactions",
      `/cards/${card}`,
      `/cards/${card}/invoices/2026`,
      `/cards/${card}/invoices/2026/11/transactions`,
      `/cards/${card}/reconcile/1/redo`,
      "/planning/nope",
      "/planning/goals/extra",
      "/accounts/42",
      "/accounts/42/statement",
      "/consultant/hack",
      "/consultant/clients/9/extra",
    ]) {
      expect(isReturnableFinclaPathname(p), p).toBe(false);
    }
  });

  it("rejeita raiz, rotas inválidas e open-redirect", () => {
    expect(isReturnableFinclaPathname("/")).toBe(false);
    expect(isReturnableFinclaPathname("/foo")).toBe(false);
    expect(isReturnableFinclaPathname("/profile/hack")).toBe(false);
    expect(isReturnableFinclaPathname("/dashboard/extra")).toBe(false);
  });
});

describe("capture + consume pós-login", () => {
  it("grava destino com path de edição de transação (sem fc_modal na query)", () => {
    capturePostLoginRedirectFromLocation({
      pathname: "/transactions/550e8400-e29b-41d4-a716-446655440000",
      searchStr: "",
    });
    expect(sessionStorage.getItem(KEY)).toBe(
      "/transactions/550e8400-e29b-41d4-a716-446655440000",
    );
  });

  it("grava e devolve href interno com query", () => {
    capturePostLoginRedirectFromLocation({
      pathname: "/transactions",
      searchStr: "?fc_modal=new-transaction",
    });
    expect(sessionStorage.getItem(KEY)).toBe(
      "/transactions?fc_modal=new-transaction",
    );
    expect(consumePostLoginNavigateArgs()).toEqual({
      href: "/transactions?fc_modal=new-transaction",
      replace: true,
    });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("não grava URLs não permitidas", () => {
    capturePostLoginRedirectFromLocation({
      pathname: "//evil.com",
      searchStr: "",
    });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("clearPostLoginRedirect remove o destino", () => {
    sessionStorage.setItem(KEY, "/goals");
    clearPostLoginRedirect();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});

describe("deep link /transactions com filtros", () => {
  const DEEP =
    "/transactions?fc_from=2026-10-01&fc_to=2026-10-31&fc_type=expense&fc_status=paid&fc_category=Alimenta%C3%A7%C3%A3o";

  it("preserva path + query inteira ida e volta", () => {
    capturePostLoginRedirectFromLocation({
      pathname: "/transactions",
      searchStr: DEEP.slice("/transactions".length),
    });
    expect(consumePostLoginNavigateArgs()).toEqual({ href: DEEP, replace: true });
  });

  it("aceita categoria com apóstrofo cru (encodeURIComponent não o escapa); a URL o normaliza para %27", () => {
    capturePostLoginRedirectFromLocation({ pathname: "/transactions", searchStr: "?fc_category=D'%C3%A1gua" });
    expect(consumePostLoginNavigateArgs()?.href).toBe("/transactions?fc_category=D%27%C3%A1gua");
  });

  it.each([
    ["//evil.com", ""],
    ["//evil.com/transactions", ""],
    ["/\\evil.com", ""],
    ["https://evil.com/transactions", ""],
    ["/transactions/../../evil", ""],
    ["/transactions", "?x=<script>"],
    ["/transactions", 'x="1'],
    ["/transactions", "//evil.com"],
  ])("não grava destino inseguro %s %s", (pathname, searchStr) => {
    capturePostLoginRedirectFromLocation({ pathname, searchStr });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("valor adulterado no storage é rejeitado na leitura (open redirect)", () => {
    for (const raw of ["//evil.com", "https://evil.com/transactions", "/\\evil.com", "javascript:alert(1)"]) {
      sessionStorage.setItem(KEY, raw);
      expect(consumePostLoginNavigateArgs()).toBeNull();
      expect(sessionStorage.getItem(KEY)).toBeNull();
    }
  });
});

