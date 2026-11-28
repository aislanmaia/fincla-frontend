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
      daysRemaining: 11,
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
