import { describe, it, expect } from "vitest";
import { BALANCE_TONES } from "../overviewTones.js";
import { cardGradient } from "../../../tokens.js";

// Cores do degradê do card principal por tom (Owner, 29/11): verde #E6F5EC, âmbar #FCEFD2, vermelho #FBE3E3; parada em 55%.
describe("degradê do card principal por tom", () => {
  it.each([
    ["red", "#FBE3E3"],
    ["amber", "#FCEFD2"],
    ["green", "#E6F5EC"],
  ])("%s começa em %s e para em 55%% (computador e celular)", (tone, hex) => {
    expect(BALANCE_TONES[tone].gradient).toBe(hex);
    expect(cardGradient(BALANCE_TONES[tone].gradient)).toBe(`radial-gradient(120% 160% at 0% 0%, ${hex} 0%, #FFFFFF 55%)`);
    expect(cardGradient(BALANCE_TONES[tone].gradient, true)).toBe(`radial-gradient(120% 120% at 0% 0%, ${hex} 0%, #FFFFFF 55%)`);
  });
});
