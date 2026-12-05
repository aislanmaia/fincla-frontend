import { describe, expect, it } from "vitest";

import { lastForms, pickLastForm, pickMetaPlacement, pickPillPlacement } from "../walletNameRow.js";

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

describe("pickLastForm: a PRIMEIRA forma que cabe (nome inteiro + ••7710; nome inteiro + ••10; nome inteiro; nome com reticências + ••10; nome com reticências)", () => {
  it.each([
    // [nome, largura da linha, selo, esperado]
    ["Loja", 132, false, "full"],
    ["Loja", 176, true, "full"], // 33+8+40+8+75 = 164
    ["Loja", 152, true, "short"], // 164 > 152; 33+8+25+8+75 = 149
    ["Loja", 128, true, "none"], // 149 > 128; 33+8+75 = 116: Loja inteira e sem final (360 px)
    ["Bradesco", 132, false, "full"], // 66+8+40 = 114
    ["Bradesco", 128, true, "short-ellipsis"], // inteiro + selo = 149 > 128; 8+25+8+75 = 116 cabe
    ["Bradesco", 176, true, "none"], // 182 > 176; Bradesco inteiro + selo = 149 cabe, sem final
    ["Bradesco", 200, true, "full"],
    ["Cartão Empresa Loja", 176, false, "none"], // 165 cabe inteiro, sem final
    ["Cartão Empresa Loja", 176, true, "short-ellipsis"], // inteiro + selo = 248 > 176; reticências + ••10 = 116
    ["Cartão Empresa Loja", 240, false, "full"],
    ["Loja", 100, true, "bare"], // nem o curto com o selo (116)
  ])("%s, linha de %i px, selo=%s -> %s", (name, avail, seal, expected) => {
    expect(pick(name, avail, seal)).toBe(expected);
  });
  it("a soma das peças escolhidas nunca passa da linha (exceto o nome, que cede com reticências nas formas 4 e 5)", () => {
    for (const avail of [80, 100, 116, 128, 132, 152, 176, 240, 400]) for (const seal of [false, true]) for (const name of Object.keys(W)) {
      const form = pick(name, avail, seal);
      const sealUsed = seal ? GAP + SEAL : 0;
      const last = form === "full" ? GAP + FULL : form === "short" || form === "short-ellipsis" ? GAP + SHORT : 0;
      const nameUsed = form === "short-ellipsis" || form === "bare" ? 0 : W[name];
      if (form !== "bare") expect(nameUsed + last + sealUsed).toBeLessThanOrEqual(avail);
    }
  });
});

describe("pickMetaPlacement: a frase 'compra hoje → fatura de …' nunca é cortada (Owner 04/12)", () => {
  it.each([
    [200, 150, "beside"],
    [150, 150, "beside"], // cabe justo
    [149, 150, "below"],
    [60, 150, "below"],
    [null, 150, "beside"], // ainda não medida: inteira, como antes de medir
    [100, 0, "beside"], // sem frase
  ])("coluna %s, frase %s -> %s", (colW, metaW, expected) => {
    expect(pickMetaPlacement({ colW, metaW })).toBe(expected);
  });
});

describe("pickPillPlacement: o título 'Fatura de {mês}' nunca corta; a etiqueta desce se não cabe ao lado (Owner 04/12)", () => {
  it.each([
    [300, 150, 100, "beside"], // 150 + 10 + 100 = 260
    [260, 150, 100, "beside"], // cabe justo
    [259, 150, 100, "below"],
    [120, 150, 100, "below"], // nem o título sozinho cabe: a etiqueta desce, o título fica inteiro
    [null, 150, 100, "beside"], // sem medida
  ])("linha %s, título %s, etiqueta %s -> %s", (rowW, titleW, pillW, expected) => {
    expect(pickPillPlacement({ rowW, titleW, pillW, gap: 10 })).toBe(expected);
  });
  it("sem etiqueta: ao lado (nada a descer)", () => {
    expect(pickPillPlacement({ rowW: 50, titleW: 150, pillW: 0, gap: 10 })).toBe("beside");
  });
});
