import { describe, expect, it } from "vitest";

import { trendLabel, trendRows } from "../TrendRow.jsx";

describe("trendLabel (FA.47): sobe · parcela fixa · volta · estável", () => {
  it.each([
    [[4500, 5200, 4800, 4000, 1500, 10000], "sobe"],
    [[0, 0, 48990, 48990, 48990, 48990], "parcela fixa"],
    [[6000, 5500, 7000, 5000, 400, 7500], "volta"],
    [[3000, 2500, 3500, 3000, 2800, 3200], "estável"],
    [[3000, 2500, 3500, 3000, 3200, 1000], null],
  ])("%j → %s", (values, label) => {
    expect(trendLabel(values)).toBe(label);
  });

  it("sem os 6 valores (algum null) não afirma nada", () => {
    expect(trendLabel([1, 2, null, 4, 5, 6])).toBeNull();
  });
});

describe("trendRows: categorias da fatura × category_breakdown do histórico", () => {
  const history = [
    { year: 2026, month: 6, category_breakdown: { Alimentação: 450 } },
    { year: 2026, month: 7, category_breakdown: { Alimentação: 520 } },
    { year: 2026, month: 8, category_breakdown: { Alimentação: 480, Moradia: 274.17 } },
    { year: 2026, month: 9, category_breakdown: { Alimentação: 400 } },
    { year: 2026, month: 10, category_breakdown: { Alimentação: 150 } },
    { year: 2026, month: 11, category_breakdown: { Alimentação: 1000, Moradia: 274.17 } },
  ];
  const cats = [{ name: "Alimentação", color: "#059669" }, { name: "Moradia", color: "#6B7280" }];

  it("seis meses por categoria; mês sem a categoria vale 0 conhecido (a fatura existe) e fatura ausente fica null", () => {
    const rows = trendRows({ history, categories: cats, selected: { year: 2026, month: 11 } });
    expect(rows[0].values).toEqual([45000, 52000, 48000, 40000, 15000, 100000]);
    expect(rows[1].values).toEqual([0, 0, 27417, 0, 0, 27417]);
    expect(rows[0].label).toBe("sobe");
  });

  it("sem histórico o bloco some (lista vazia)", () => {
    expect(trendRows({ history: [], categories: cats, selected: { year: 2026, month: 11 } })).toEqual([]);
  });
});
