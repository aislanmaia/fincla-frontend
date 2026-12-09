/**
 * Situação da parcela (R-D8, D20) e agrupamento “pagas antes do Fincla” (R-D7) — `installmentStatus.js` (SPEC-telas A6).
 */
import { describe, expect, it } from "vitest";
import { T } from "../../../../tokens.js";
import { INSTALLMENT_STATUSES, installmentStatusLabel, installmentStatusTone, paidBeforeGroupText } from "../installmentStatus.js";

const TODAY = "2026-12-05";
const row = (status, due_date = "2026-12-10") => ({ status, due_date });

describe("R-D8 situação → texto", () => {
  it.each([
    ["projected", "prevista"],
    ["due", "a pagar"],
    ["paid", "paga"],
    ["partially_paid", "parcial"],
    ["overdue", "atrasada"],
    ["paid_before_fincla", "paga antes do Fincla"],
    ["to_confirm", "a confirmar"],
  ])("%s → %s", (status, label) => expect(installmentStatusLabel(row(status), { today: TODAY })).toBe(label));

  it("a próxima prevista diz em quantos dias: 13ª em 10/12 com hoje 05/12 → “prevista em 5 dias”", () => {
    expect(installmentStatusLabel(row("projected"), { today: TODAY, isNext: true })).toBe("prevista em 5 dias");
  });
  it("janela de 1 a 7 dias; 1 dia no singular; 0 → “vence hoje”; 8 ou mais → “prevista”", () => {
    expect(installmentStatusLabel(row("projected", "2026-12-06"), { today: TODAY, isNext: true })).toBe("prevista em 1 dia");
    expect(installmentStatusLabel(row("projected", "2026-12-12"), { today: TODAY, isNext: true })).toBe("prevista em 7 dias");
    expect(installmentStatusLabel(row("projected", "2026-12-05"), { today: TODAY, isNext: true })).toBe("vence hoje");
    expect(installmentStatusLabel(row("projected", "2026-12-13"), { today: TODAY, isNext: true })).toBe("prevista");
  });
  it("só a próxima ganha a contagem; a virada de ano conta dias civis", () => {
    expect(installmentStatusLabel(row("projected"), { today: TODAY })).toBe("prevista");
    expect(installmentStatusLabel(row("projected", "2027-01-02"), { today: "2026-12-30", isNext: true })).toBe("prevista em 3 dias");
  });
  it("todas as situações do contrato têm texto", () => {
    expect(INSTALLMENT_STATUSES).toEqual(["paid_before_fincla", "paid", "partially_paid", "due", "overdue", "to_confirm", "projected", "settled"]);
    for (const s of INSTALLMENT_STATUSES) expect(installmentStatusLabel(row(s), { today: TODAY })).toBeTruthy();
  });
});

describe("D20 situação → cor da etiqueta", () => {
  it.each([
    ["projected", T.inkMid, T.grayLight],
    ["due", T.blueDeep, T.blueLight],
    ["paid", T.greenDeep, T.greenLight],
    ["partially_paid", T.amberInk, T.amberLight],
    ["to_confirm", T.amberInk, T.amberLight],
    ["overdue", T.redDeep, T.redLight],
    ["paid_before_fincla", T.inkLight, T.bg],
  ])("%s", (status, color, background) => expect(installmentStatusTone(status)).toEqual({ color, background }));
});

describe("R-D7 “antes do Fincla” vira uma linha", () => {
  it("8 linhas → “1ª a 8ª” / “dez/25 a jul/26”", () => {
    expect(paidBeforeGroupText({ kind: "paid_before_group", from_number: 1, to_number: 8, from_due: "2025-12-10", to_due: "2026-07-10" })).toEqual({
      numbers: "1ª a 8ª", period: "dez/25 a jul/26",
    });
  });
  it("uma só → “1ª” e um mês", () => {
    expect(paidBeforeGroupText({ from_number: 1, to_number: 1, from_due: "2025-12-10", to_due: "2025-12-10" })).toEqual({ numbers: "1ª", period: "dez/25" });
  });
});
