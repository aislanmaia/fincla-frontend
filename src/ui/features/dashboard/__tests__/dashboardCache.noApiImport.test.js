import { describe, it, expect, vi } from "vitest";

/* Guarda da armadilha: ouvir "cartão criado" não pode puxar a camada de API. Um teste que mocka `api/creditCards`
 * sem `onCreditCardCreated` (ou o setup do Vitest, que carrega o cache antes de qualquer mock) precisa conseguir
 * importar `dashboardCache`. */
vi.mock("../../../../api/creditCards", () => ({}));

describe("dashboardCache não depende de api/creditCards", () => {
  it("importa mesmo com api/creditCards mockado sem onCreditCardCreated", async () => {
    // O setup do Vitest já carregou dashboardCache antes do vi.mock deste arquivo: sem zerar o registro, o import
    // abaixo devolveria o módulo em cache e o teste passaria mesmo com a aresta de volta.
    vi.resetModules();
    const mod = await import("../dashboardCache.js");
    expect(typeof mod.invalidateCachedInvoices).toBe("function");
  });
});
