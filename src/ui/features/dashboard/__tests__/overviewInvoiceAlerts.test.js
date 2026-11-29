import { describe, expect, it } from "vitest";
import { alertHeadline, withInvoiceAlerts } from "../overviewAlertsView.js";

const headlineText = (alert) => alertHeadline(alert).map((p) => p.text).join("");

const entry = (over) => ({ cardId: 1, name: "Principal •• 4821", shortName: over?.name ?? "Principal", status: "closed", isOverdue: false, dueDate: "2026-12-02", amount: 312.9, currency: "BRL", ...over });
const server = () => ({
  period_start: "2026-11-01", period_end: "2026-11-30",
  counts: { urgent: 1, attention: 1, on_track: 1 },
  alerts: [
    { id: "u1", type: "spending_above_income", level: "urgent" },
    { id: "a1", type: "budget_near_limit", level: "attention", category: { name: "Lazer" }, budget: { usage_percent: 82 } },
    { id: "o1", type: "result_on_track", level: "on_track" },
  ],
});

describe("aviso de fatura na lista dos avisos de hoje (#374)", () => {
  it("entra no início do Atenção, depois dos Urgentes, com o texto 'Fatura do X vence em N dias'", () => {
    const out = withInvoiceAlerts(server(), [entry()], "2026-11-27");
    expect(out.alerts.map((a) => a.id)).toEqual(["u1", "invoice-due-1", "a1", "o1"]);
    const inv = out.alerts[1];
    expect(inv.level).toBe("attention");
    expect(headlineText(inv)).toBe("Fatura do Principal vence em 5 dias");
    expect(out.counts).toEqual({ urgent: 1, attention: 2, on_track: 1 });
  });

  it("vencida ou vencendo hoje é Urgente e abre o grupo Urgente", () => {
    const out = withInvoiceAlerts(server(), [entry({ dueDate: "2026-11-27" }), entry({ cardId: 2, name: "Loja", dueDate: "2026-11-20" })], "2026-11-27");
    expect(out.alerts.map((a) => a.id)).toEqual(["invoice-due-1", "invoice-due-2", "u1", "a1", "o1"]);
    expect(out.alerts.map(headlineText).slice(0, 2)).toEqual(["Fatura do Principal vence hoje", "Fatura do Loja venceu há 7 dias"]);
    expect(out.counts.urgent).toBe(3);
  });

  it("não avisa fatura paga, nem a que vence daqui a mais de 7 dias, e não mexe na resposta do servidor", () => {
    const base = server();
    const out = withInvoiceAlerts(base, [entry({ status: "paid" }), entry({ cardId: 2, dueDate: "2026-12-05" })], "2026-11-27");
    expect(out.alerts.map((a) => a.id)).toEqual(["u1", "a1", "o1"]);
    expect(base.alerts).toHaveLength(3);
    expect(withInvoiceAlerts(null, [entry()], "2026-11-27")).toBeNull();
  });

  it("1 dia fica no singular", () => {
    const out = withInvoiceAlerts(server(), [entry({ dueDate: "2026-11-28" })], "2026-11-27");
    expect(headlineText(out.alerts[1])).toBe("Fatura do Principal vence em 1 dia");
  });

  it("fatura ABERTA não gera aviso (ainda não fechou e não dá para pagar), mesmo vencendo em 5 dias", () => {
    const out = withInvoiceAlerts(server(), [entry({ status: "open" })], "2026-11-27");
    expect(out.alerts.map((a) => a.id)).toEqual(["u1", "a1", "o1"]);
    expect(out.counts).toEqual({ urgent: 1, attention: 1, on_track: 1 });
  });

  it("fatura vencida (is_overdue) gera aviso mesmo com status aberta no servidor", () => {
    const out = withInvoiceAlerts(server(), [entry({ status: "open", isOverdue: true, dueDate: "2026-11-20" })], "2026-11-27");
    expect(out.alerts[0].id).toBe("invoice-due-1");
    expect(out.alerts[0].level).toBe("urgent");
  });
});
