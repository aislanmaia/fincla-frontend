import { describe, expect, it } from "vitest";

import { limitMetric } from "../LimitBar.jsx";

const loja = { id: 1, currency: "BRL", credit_limit: "1000.00", used_limit: "1078.47", color: "#F59E0B" };
const plain = (s) => s.replace(/\s/g, " ");

describe("limitMetric figures (mobile sheet, Owner 04/12)", () => {
  it("over the limit: shows limit, used and excess, and where the use comes from when it adds up", () => {
    const m = limitMetric({ card: loja, openCents: 50000, overdueCents: [31576], overdueMonths: [11], openMonth: 12, futureCents: 26271 });
    expect(m.headline).toContain(" ");
    expect(plain(m.headline)).toBe("Passou R$ 78,47 do limite");
    expect(m.figures.map((f) => [f.label, plain(f.value)])).toEqual([
      ["Limite cadastrado", "R$ 1.000,00"], ["Em uso agora", "R$ 1.078,47"], ["Acima do limite", "R$ 78,47"],
    ]);
    expect(m.parts.map((p) => p.label)).toEqual(["Fatura de novembro (vencida)", "Fatura de dezembro (aberta)", "Parcelas das próximas faturas"]);
    expect(m.overSegments[0].percent + m.overSegments[1].percent).toBeCloseTo(100);
  });
  it("never shows a breakdown that does not add up to the used limit", () => {
    const m = limitMetric({ card: loja, openCents: 50000, overdueCents: [31576], overdueMonths: [11], openMonth: 12, futureCents: 1 });
    expect(m.parts).toBeNull();
    expect(m.figures).toHaveLength(3);
  });
  it("within the limit: limit, used and free", () => {
    const m = limitMetric({ card: { ...loja, used_limit: "260.87" }, openCents: 0, futureCents: null });
    expect(m.figures.map((f) => f.label)).toEqual(["Limite cadastrado", "Em uso agora", "Livre"]);
    expect(plain(m.figures[2].value)).toBe("R$ 739,13");
  });
});
