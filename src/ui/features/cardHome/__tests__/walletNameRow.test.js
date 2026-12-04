import { describe, expect, it } from "vitest";

import { lastForms, pickLastForm } from "../walletNameRow.js";

// Larguras medidas no navegador (Geist, px): nomes 16/700, final 13/400, selo "Conferir" 11/700 com ponto e padding.
const W = { Loja: 33, Bradesco: 66, "Cartão Empresa Loja": 165 };
const FULL = 40;
const SHORT = 25;
const SEAL = 75;
const GAP = 8;
const pick = (name, avail, seal) => pickLastForm({ avail, nameW: W[name], fullW: FULL, shortW: SHORT, sealW: seal ? SEAL : 0, gap: GAP });

describe("lastForms: sempre os ÚLTIMOS dígitos", () => {
  it("••7710 e ••10 (BUG-17: nunca ••77)", () => {
    expect(lastForms("7710")).toEqual({ full: "••7710", short: "••10" });
    expect(lastForms("4821").short).toBe("••21");
  });
  it("sem final, nada", () => {
    expect(lastForms(null)).toEqual({ full: "", short: "" });
    expect(lastForms("")).toEqual({ full: "", short: "" });
  });
});

describe("pickLastForm: inteiro se o nome cabe inteiro com ele; senão curto; nada só se nem o curto cabe ao lado do selo", () => {
  it.each([
    // [nome, largura da linha, selo, esperado]
    ["Loja", 132, false, "full"],
    ["Loja", 152, false, "full"],
    ["Loja", 176, true, "full"], // 33+8+40+8+75 = 164
    ["Loja", 152, true, "short"], // 164 > 152; 8+25+8+75 = 116 cabe
    ["Bradesco", 132, false, "full"], // 66+8+40 = 114
    ["Bradesco", 132, true, "short"], // 197 > 132; 116 cabe: nome pode ganhar reticências
    ["Bradesco", 176, true, "short"],
    ["Bradesco", 200, true, "full"],
    ["Cartão Empresa Loja", 176, false, "short"],
    ["Cartão Empresa Loja", 176, true, "short"],
    ["Cartão Empresa Loja", 240, false, "full"],
    ["Loja", 100, true, "none"], // 116 > 100
  ])("%s, linha de %i px, selo=%s -> %s", (name, avail, seal, expected) => {
    expect(pick(name, avail, seal)).toBe(expected);
  });
  it("a soma das peças escolhidas (menos o nome) nunca passa da linha", () => {
    for (const avail of [80, 100, 116, 132, 152, 176, 240, 400]) for (const seal of [false, true]) for (const name of Object.keys(W)) {
      const form = pick(name, avail, seal);
      const used = (form === "full" ? GAP + FULL : form === "short" ? GAP + SHORT : 0) + (seal ? GAP + SEAL : 0);
      if (form !== "none") expect(used).toBeLessThanOrEqual(avail);
    }
  });
});
