/** @vitest-environment jsdom */
import { afterAll, afterEach, beforeAll, describe, it, expect } from "vitest";
import { setupServer } from "msw/node";
import { HttpResponse, http } from "msw";

import { createCreditCard } from "../../../../api/creditCards";
import { clearDashboardCache, readCachedInvoices, writeCachedInvoices } from "../dashboardCache.js";

const server = setupServer(http.post("*/v1/credit-cards", () => HttpResponse.json({ id: 1 }, { status: 201 })));
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("cartão criado por qualquer caminho apaga a leitura guardada das faturas", () => {
  it("createCreditCard (a base de Nova Transação, Cartões e onboarding) derruba o 'sem cartão' guardado", async () => {
    clearDashboardCache();
    writeCachedInvoices("org-x", "2026-11-30", { status: "ready", entries: [], rows: [], failedCards: 0, failed: [], cardCount: 0 }, 0, "org-x");
    expect(readCachedInvoices("org-x", "2026-11-30", 0)).not.toBeNull();
    await createCreditCard({ organization_id: "org-x", last4: "1234", brand: "Visa", due_day: 5 });
    expect(readCachedInvoices("org-x", "2026-11-30", 0)).toBeNull();
  });
});
