import { describe, expect, it } from "vitest";
import { cardLineEntries, listGroups, onTrackSummary } from "../overviewAlertsView.js";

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

  it("o 'Bom' do ritmo (que o card mostra) entra primeiro no Em dia e é tocável (abre o detalhe do ritmo)", () => {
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

describe("cardLineEntries — as linhas do card, da mais grave para a menos grave", () => {
  const count = (alerts, level) => alerts.filter((x) => x.level === level).length;
  const response = (alerts, extra = {}) => ({ counts: { urgent: count(alerts, "urgent"), attention: count(alerts, "attention"), on_track: count(alerts, "on_track") }, alerts, ...extra });
  const entries = (alerts, rhythm, extra) => {
    const r = response(alerts, extra);
    return cardLineEntries(r, { rhythm, summary: onTrackSummary(alerts) }).entries.map((e) => e.alertId);
  };
  const split = (alerts, rhythm, extra) => {
    const { entries: shown, hidden } = cardLineEntries(response(alerts, extra), { rhythm, summary: onTrackSummary(alerts) });
    return { shown: shown.map((e) => e.alertId), hidden: hidden.map((e) => e.alertId) };
  };

  it("o ritmo Bom NÃO vem primeiro: Urgente, Atenção e só depois o Bom e o resumo do Em dia", () => {
    expect(entries([URGENT, ATT, RESULT, CATS], BOM)).toEqual(["u", "a", "rhythm", "ontrack_summary"]);
  });

  it("o ritmo entra na posição do nível dele, antes dos avisos do mesmo nível", () => {
    const att = { id: "rhythm", level: "attention", parts: [{ text: "x" }] };
    const urg = { id: "rhythm", level: "urgent", parts: [{ text: "x" }] };
    expect(entries([URGENT, ATT], att)).toEqual(["u", "rhythm", "a"]);
    expect(entries([URGENT, ATT], urg)).toEqual(["rhythm", "u", "a"]);
  });

  it("tudo em dia: o ritmo e depois o positivo (que só abre detalhe com orçamentos abaixo de 70%)", () => {
    expect(entries([], BOM, { highest_budget_usage_percent: 40 })).toEqual(["rhythm", "positive"]);
    expect(entries([], null, { highest_budget_usage_percent: null })).toEqual([null]);
  });

  // Prancha "Vários avisos": "Até 3 linhas, do mais urgente para o menos; o resto vira +N". A linha do ritmo e o positivo
  // CONTAM como linha; o resumo "N pontos em dia" é o fecho (a prancha mostra 3 avisos e ele por baixo).
  describe("no máximo 3 linhas; o resto vira +N", () => {
    const ATT2 = { id: "a2", level: "attention", type: "category_above_average", category: { tag_id: "t3", name: "Alimentação" } };
    const ATT3 = { id: "a3", level: "attention", type: "budget_near_limit", category: { tag_id: "t4", name: "Mercado" } };

    it("4 itens (ritmo em Atenção + 3 avisos): as 3 linhas mais graves ficam e a de menor prioridade vira +1", () => {
      const att = { id: "rhythm", level: "attention", parts: [{ text: "x" }] };
      expect(split([URGENT, ATT, ATT2], att)).toEqual({ shown: ["u", "rhythm", "a"], hidden: ["a2"] });
    });

    it("4 avisos de verdade (1 Urgente + 3 Atenção): 3 linhas e +1, na ordem do servidor", () => {
      expect(split([URGENT, ATT, ATT2, ATT3], null)).toEqual({ shown: ["u", "a", "a2"], hidden: ["a3"] });
    });

    it("o ritmo Bom é a linha menos grave: com 3 avisos ele é que vira +1, e o resumo do Em dia continua no fecho", () => {
      expect(split([URGENT, ATT, ATT2, RESULT, CATS], BOM)).toEqual({ shown: ["u", "a", "a2", "ontrack_summary"], hidden: ["rhythm"] });
    });

    it("com até 3 linhas nada fica escondido", () => {
      expect(split([URGENT, ATT], BOM)).toEqual({ shown: ["u", "a", "rhythm"], hidden: [] });
    });
  });
});
