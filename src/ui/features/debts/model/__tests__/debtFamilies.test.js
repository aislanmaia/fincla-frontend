/** R-G9 e a regra `DEBT_FAMILY_COLOR` (SPEC-telas A2/A3). */
import { describe, expect, it } from "vitest";
import { T } from "../../../../tokens.js";
import { CARDS_FAMILY, DEBT_FAMILY_COLOR, familyColor, familyLabel } from "../debtFamilies.js";

describe("R-G9 família", () => {
  it.each([
    ["home", "Imóvel"],
    ["vehicle", "Veículo"],
    ["loans", "Empréstimos"],
    ["overdraft", "Cheque especial"],
    ["people", "Pessoas"],
    ["other", "Outros"],
    [CARDS_FAMILY, "Cartões"],
  ])("%s → %s", (family, label) => expect(familyLabel(family)).toBe(label));
  it("chave desconhecida → Outros", () => {
    expect(familyLabel("crypto")).toBe("Outros");
    expect(familyLabel(undefined)).toBe("Outros");
  });
});

describe("DEBT_FAMILY_COLOR (regra, não cor nova)", () => {
  it("Imóvel azul · Veículo roxo · Empréstimos âmbar · Cartões neutro · Outros inkGhost · Cheque especial vermelho · Pessoas verde", () => {
    expect(DEBT_FAMILY_COLOR).toEqual({
      home: T.blue, vehicle: T.purple, loans: T.amber, cards: T.categoryNeutral, other: T.inkGhost, overdraft: T.red, people: T.green,
    });
  });
  it("as sete cores são distintas", () => {
    expect(new Set(Object.values(DEBT_FAMILY_COLOR)).size).toBe(7);
  });
  it("família desconhecida pinta como Outros", () => {
    expect(familyColor("crypto")).toBe(T.inkGhost);
    expect(familyColor("vehicle")).toBe(T.purple);
  });
});
