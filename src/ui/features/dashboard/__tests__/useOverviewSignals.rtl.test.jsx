/** @vitest-environment jsdom */
import React from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { useOverviewSignals } from "../useOverviewSignals.js";
import { apiBudgetNearLimit } from "../../../../test/fakeDashboardApi.js";

/**
 * Revisão de conjunto, achado 5: no quadro logo depois da troca de organização (a página não remonta) os
 * avisos da anterior não podem sair do hook, nem por um render.
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
afterEach(() => { server.resetHandlers(); cleanup(); localStorage.clear(); });

function Probe({ organizationId, seen }) {
  const s = useOverviewSignals({ organizationId, enabled: true, today: "2026-04-15", refreshKey: 0, invoiceEntries: [] });
  seen.push({ organizationId, names: (s.alertsResponse?.alerts ?? []).map((a) => a.category?.name), budget: s.budgetAlert?.categoryName ?? null, income: s.incomeToday });
  return null;
}

describe("useOverviewSignals: troca de organização", () => {
  it("nenhum render da org B carrega o aviso, o orçamento ou a receita de hoje da org A", async () => {
    let releaseB;
    const gateB = new Promise((r) => { releaseB = r; });
    server.use(
      http.get("*/v1/overview/alerts", async ({ request }) => {
        const org = new URL(request.url).searchParams.get("organization_id");
        if (org === "org-B") await gateB;
        return HttpResponse.json({ organization_id: org, as_of_date: "2026-04-15", period_start: "2026-04-01", period_end: "2026-04-30", days_remaining: 15, alerts: org === "org-A" ? [apiBudgetNearLimit({ name: "Lazer" })] : [], counts: { urgent: 0, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, month_result: null });
      }),
      http.get("*/v1/transactions/summary", ({ request }) => {
        const org = new URL(request.url).searchParams.get("organization_id");
        return HttpResponse.json({ total_income: org === "org-A" ? 777 : 0, total_expenses: 0, total_refunds: 0, balance: 0, total_transactions: 0 });
      }),
    );
    const seen = [];
    const view = render(<Probe organizationId="org-A" seen={seen} />);
    await waitFor(() => expect(seen.at(-1)).toMatchObject({ budget: "Lazer", income: 777 }));
    seen.length = 0;
    view.rerender(<Probe organizationId="org-B" seen={seen} />);
    releaseB();
    await waitFor(() => expect(seen.some((r) => r.income === 0)).toBe(true));
    for (const r of seen) {
      expect(r.organizationId).toBe("org-B");
      expect(r.names).not.toContain("Lazer");
      expect(r.budget).toBeNull();
      expect(r.income).not.toBe(777);
    }
  });
});
