import { afterEach, describe, expect, it } from "vitest";
import { RHYTHM_TONE_LIMITS, rhythmTone } from "../overviewThresholds.js";

describe("rhythmTone — tom do ritmo (gasto − previsto) ÷ renda mensal, em pontos", () => {
  const income = 1000;
  it("verde com a diferença ≤ 0 (abaixo ou exatamente no previsto)", () => {
    expect(rhythmTone(400, 500, income)).toBe("green");
    expect(rhythmTone(500, 500, income)).toBe("green");
  });
  it("âmbar de 0 a 10 pontos acima (10 inclusive)", () => {
    expect(rhythmTone(501, 500, income)).toBe("amber");
    expect(rhythmTone(600, 500, income)).toBe("amber");
  });
  it("vermelho acima de 10 pontos", () => {
    expect(rhythmTone(601, 500, income)).toBe("red");
    expect(rhythmTone(900, 500, income)).toBe("red");
  });
  it("sem renda conhecida não há tom (ausência não vira zero)", () => {
    expect(rhythmTone(100, 50, 0)).toBeNull();
    expect(rhythmTone(100, 50, null)).toBeNull();
    expect(rhythmTone(null, 50, 1000)).toBeNull();
    expect(rhythmTone(100, undefined, 1000)).toBeNull();
  });
  describe("a constante única", () => {
    const original = { ...RHYTHM_TONE_LIMITS };
    afterEach(() => Object.assign(RHYTHM_TONE_LIMITS, original));
    it("vale 0 para o verde e 10 pontos para o âmbar", () => {
      expect(RHYTHM_TONE_LIMITS).toEqual({ greenUpTo: 0, amberUpTo: 10 });
    });
    it("trocar o limite muda o tom", () => {
      expect(rhythmTone(620, 500, income)).toBe("red");
      RHYTHM_TONE_LIMITS.amberUpTo = 15;
      expect(rhythmTone(620, 500, income)).toBe("amber");
    });
  });
});
