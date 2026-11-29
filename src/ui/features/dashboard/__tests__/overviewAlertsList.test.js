import { describe, expect, it } from "vitest";
import { listGroups } from "../overviewAlertsView.js";

const text = (parts) => parts.map((p) => p.text).join("");
const URGENT = { id: "u", level: "urgent", type: "budget_exceeded", category: { tag_id: "t1", name: "Delivery" }, budget: { over_by: { amount: "140", currency: "BRL" } } };
const ATT = { id: "a", level: "attention", type: "budget_near_limit", category: { tag_id: "t2", name: "Lazer" }, budget: { usage_percent: 86 } };
const RESULT = { id: "r", level: "on_track", type: "result_on_track", result: { result: { amount: "2080", currency: "BRL" } } };
const CATS = { id: "c", level: "on_track", type: "categories_on_track", on_track_categories: [1, 2, 3, 4, 5, 6] };
const BOM = { id: "rhythm", level: "on_track", parts: [{ text: "Gastou " }, { text: "R$ 613", bold: true }, { text: " a menos que o previsto até hoje" }] };

const summary = (groups) => groups.map((g) => `${g.heading} · ${g.items.length}`);

describe("listGroups — a lista da gaveta", () => {
  it("mantém Urgente, Atenção e Em dia, e a ordem do servidor dentro de cada nível", () => {
    const g = listGroups({ counts: { urgent: 1, attention: 1, on_track: 2 }, alerts: [URGENT, ATT, RESULT, CATS] });
    expect(summary(g)).toEqual(["Urgente · 1", "Atenção · 1", "Em dia · 2"]);
    expect(g[2].items.map((i) => i.alertId)).toEqual(["r", "c"]);
  });

  it("o 'Bom' do ritmo (que o card mostra) entra primeiro no Em dia, sem detalhe para abrir", () => {
    const g = listGroups({ counts: { urgent: 1, attention: 0, on_track: 1 }, alerts: [URGENT, RESULT] }, { rhythm: BOM });
    expect(summary(g)).toEqual(["Urgente · 1", "Em dia · 2"]);
    const [ritmo, resultado] = g[1].items;
    expect(text(ritmo.parts)).toBe("Gastou R$ 613 a menos que o previsto até hoje");
    expect(ritmo.alertId).toBe("rhythm");
    expect(resultado.alertId).toBe("r");
  });

  it("o ritmo em Atenção ou Urgente vai para o nível dele, primeiro", () => {
    const att = { level: "attention", parts: [{ text: "Gastou R$ 100 a mais que o previsto até hoje" }] };
    const g = listGroups({ counts: { urgent: 1, attention: 1, on_track: 0 }, alerts: [URGENT, ATT] }, { rhythm: att });
    expect(g.find((x) => x.level === "attention").items.map((i) => i.alertId)).toEqual(["rhythm", "a"]);
  });

  it("sem nada em dia o grupo Em dia não aparece (nada de texto inventado)", () => {
    const g = listGroups({ counts: { urgent: 1, attention: 0, on_track: 0 }, alerts: [URGENT] });
    expect(summary(g)).toEqual(["Urgente · 1"]);
  });

  it("sem Urgente nem Atenção o positivo do card entra no Em dia (F-28), depois do ritmo", () => {
    const g = listGroups(
      { counts: { urgent: 0, attention: 0, on_track: 1 }, highest_budget_usage_percent: 55, alerts: [RESULT] },
      { rhythm: BOM },
    );
    expect(summary(g)).toEqual(["Em dia · 3"]);
    expect(g[0].items.map((i) => i.alertId)).toEqual(["rhythm", "positive", "r"]);
    expect(text(g[0].items[1].parts)).toBe("Todos os orçamentos abaixo de 70%");
  });

  it("sem orçamentos o positivo é o texto neutro e não tem detalhe; com aviso a resolver ele não aparece", () => {
    const calm = listGroups({ counts: { urgent: 0, attention: 0, on_track: 0 }, highest_budget_usage_percent: null, alerts: [] });
    expect(text(calm[0].items[0].parts)).toBe("Nada pede atenção hoje");
    expect(calm[0].items[0].alertId).toBeNull();
    const busy = listGroups({ counts: { urgent: 1, attention: 0, on_track: 0 }, highest_budget_usage_percent: 40, alerts: [URGENT] });
    expect(summary(busy)).toEqual(["Urgente · 1"]);
  });
});
