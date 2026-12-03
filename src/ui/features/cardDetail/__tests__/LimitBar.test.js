import { describe, expect, it } from "vitest";

import { T } from "../../../tokens.js";
import { limitMetric } from "../LimitBar.jsx";

const money = (amount) => ({ amount: Number(amount).toFixed(2), currency: "BRL" });
const card = (o = {}) => ({ id: 1, currency: "BRL", color: "#7C3AED", credit_limit: money(8000), used_limit: money(7260.87), ...o });

describe("limitMetric (FA.12–FA.16, N4–N8): 'Limite usado agora' vem do cartão", () => {
  it("Principal: 91% + Atenção, 2 segmentos e a frase do FA.14 (R$ 739,13 · 5.622,62)", () => {
    const m = limitMetric({ card: card(), openCents: 163825, overdueCents: [], futureCents: 562262, openIsSelected: true });
    expect(m).toMatchObject({ state: "ok", percentText: "91%", attention: true });
    expect(m.line).toBe("livre R$ 739,13 de R$ 8.000,00 · esta fatura R$ 1.638,25 + parcelas futuras R$ 5.622,62");
    expect(m.segments.map((s) => s.kind)).toEqual(["now", "future"]);
    expect(m.segments[0].percent).toBeCloseTo(20.478, 2);
    expect(m.segments[1].percent).toBeCloseTo(70.28, 2);
  });

  it("usa used_limit do cartão: o % da fatura (limit_usage_percent) é ignorado", () => {
    const m = limitMetric({ card: card({ used_limit: money(4000) }), openCents: 100000, overdueCents: [], futureCents: 300000, openIsSelected: true, invoiceLimitPercent: 5 });
    expect(m.percentText).toBe("50%");
    expect(m.attention).toBe(false);
  });

  it("composição só quando V + A + Y fecham o used_limit; com vencida usa a frase da N8", () => {
    const closes = limitMetric({ card: card({ credit_limit: money(5000), used_limit: money(1000) }), openCents: 50000, overdueCents: [30000], futureCents: 20000, openIsSelected: true });
    expect(closes.line).toBe("livre R$ 4.000,00 de R$ 5.000,00 · R$ 300,00 vencida + R$ 500,00 aberta + R$ 200,00 de parcelas");
    const off = limitMetric({ card: card({ credit_limit: money(5000), used_limit: money(1000) }), openCents: 50000, overdueCents: [], futureCents: 20000, openIsSelected: true });
    expect(off.line).toBe("livre R$ 4.000,00 de R$ 5.000,00");
  });

  it("fatura escolhida que não é a aberta: sem composição (a frase fala da aberta)", () => {
    const m = limitMetric({ card: card(), openCents: 163825, overdueCents: [], futureCents: 562262, openIsSelected: false });
    expect(m.line).toBe("livre R$ 739,13 de R$ 8.000,00");
  });

  it("nunca vermelho: estourado fica âmbar em 100%, com 'Limite: conferir' e o detalhe da N7", () => {
    const m = limitMetric({ card: card({ credit_limit: money(1000), used_limit: money(1078.47) }), openCents: 52941, overdueCents: [31576], futureCents: 23330, openIsSelected: false, oldestClosed: { year: 2026, month: 11 } });
    expect(m).toMatchObject({ state: "conferir", title: "Limite: conferir", dot: true });
    expect(m.segments).toEqual([{ kind: "over", percent: 100 }]);
    expect(m.detail.text).toBe("Os lançamentos passam R$ 78,47 do limite cadastrado (R$ 1.000,00). Confira o limite ou se alguma fatura já foi paga.");
    expect(m.detail.markPaidLabel).toBe("Marcar fatura de novembro como paga");
    expect(JSON.stringify(m)).not.toMatch(/red/i);
    expect(m.barTone).toBe("amber");
    expect(T.amber).toBeTruthy();
  });

  it("sem limite: 'Limite não informado · Informar limite', sem barra; limite desconhecido: 'Limite: —'", () => {
    expect(limitMetric({ card: card({ credit_limit: null }), openCents: 1, overdueCents: [], futureCents: 0 })).toMatchObject({ state: "sem-limite", line: "Limite não informado", action: "Informar limite", segments: [] });
    expect(limitMetric({ card: card({ used_limit: null }), openCents: 1, overdueCents: [], futureCents: 0 })).toMatchObject({ state: "desconhecido", title: "Limite: —", segments: [] });
  });

  it("parcelas futuras desconhecidas (complete=false): a barra é um segmento só e a frase não inventa o 'Y'", () => {
    const m = limitMetric({ card: card(), openCents: 163825, overdueCents: [], futureCents: null, openIsSelected: true });
    expect(m.segments.map((s) => s.kind)).toEqual(["now"]);
    expect(m.line).toBe("livre R$ 739,13 de R$ 8.000,00");
  });
});
