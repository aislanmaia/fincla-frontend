/**
 * O contrato do `GET /v1/overview/alerts`, preso ao exemplo do backend.
 *
 * `overview_alerts.example.json` é cópia de `fincla-api/docs/contracts/overview_alerts.example.json`
 * (guardada lá por um teste contra o modelo). Aqui se prova o que a Visão Geral LÊ dele:
 * o aviso "orçamento ≥ 80%" (tipo `budget_near_limit`) que alimenta a frase do topo.
 */
import { describe, it, expect } from "vitest";
import exemplo from "../__fixtures__/overview_alerts.example.json";
import { pickBudgetNearLimit } from "../overviewAlerts";

describe("overview alerts — aviso de orçamento perto do limite", () => {
  it("lê categoria, uso e dias restantes do primeiro budget_near_limit (já na ordem do servidor)", () => {
    expect(pickBudgetNearLimit(exemplo.overview_alerts)).toEqual({
      categoryName: "Lazer",
      categoryTagId: "0c2f4a8e-1b3d-4e5f-9a6b-7c8d9e0f1a22",
      usagePercent: 86,
      daysRemaining: 10,
    });
  });

  it("orçamento estourado NÃO é 'perto do limite': tem outro nível e outra frase", () => {
    const soEstourado = { ...exemplo.overview_alerts, alerts: exemplo.overview_alerts.alerts.filter((a) => a.type === "budget_exceeded") };
    expect(pickBudgetNearLimit(soEstourado)).toBeNull();
  });

  it("resposta sem avisos ou ausente: nenhum aviso, sem inventar", () => {
    expect(pickBudgetNearLimit(exemplo.income_alerts)).toBeNull();
    expect(pickBudgetNearLimit(null)).toBeNull();
    expect(pickBudgetNearLimit({})).toBeNull();
  });

  it("com dois avisos do tipo, vale o primeiro: o servidor já ordena, o cliente não reordena", () => {
    const alerts = exemplo.overview_alerts.alerts;
    const near = alerts.find((a) => a.type === "budget_near_limit");
    const outro = { ...near, id: "x", category: { ...near.category, name: "Mercado" }, budget: { ...near.budget, usage_percent: 99 } };
    const r = { ...exemplo.overview_alerts, alerts: [near, outro] };
    expect(pickBudgetNearLimit(r).categoryName).toBe("Lazer");
  });
});

describe("overview alerts — números dos detalhes (A, B, C)", () => {
  const alerts = exemplo.overview_alerts.alerts;
  const byType = (type) => alerts.find((a) => a.type === type);

  it("'faltam N dias' não conta hoje: dia 20 → 10, e o 'por dia' divide pelo mesmo número (84 ÷ 10 = 8,40)", () => {
    expect(exemplo.overview_alerts.days_remaining).toBe(10);
    const b = byType("budget_near_limit").budget;
    expect(b.days_remaining).toBe(10);
    expect(b.per_day).toEqual({ amount: "8.40", currency: "BRL" });
    expect(Number(b.remaining.amount) / b.days_remaining).toBeCloseTo(Number(b.per_day.amount), 2);
  });

  it("A: 'Mês a mês' vem de baseline_totals (mesma ordem de baseline_months) e a média é a soma ÷ 3", () => {
    const t = byType("category_above_average").trend;
    expect(t.baseline_totals.map((m) => m.month)).toEqual(t.baseline_months);
    const sum = t.baseline_totals.reduce((acc, m) => acc + Number(m.total.amount), 0);
    expect(sum / 3).toBeCloseTo(Number(t.average.amount), 2);
    expect(t.top_details.map((d) => d.name)).toEqual(["Mercado", "Delivery"]);
  });

  it("C: contagem de lançamentos e resultado sem o excedente; o resultado do mês vem no topo", () => {
    const b = byType("budget_exceeded").budget;
    expect(b.transaction_count).toBe(3);
    expect(b.result_without_overage).toEqual({ amount: "2220.00", currency: "BRL" });
    expect(exemplo.overview_alerts.month_result.result).toEqual({ amount: "2080.00", currency: "BRL" });
    expect(exemplo.income_alerts.month_result.result.amount).toBe("-6500.00");
  });
});
