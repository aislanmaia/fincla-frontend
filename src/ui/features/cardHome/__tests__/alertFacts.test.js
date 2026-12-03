import { describe, expect, it } from "vitest";

import { alertFacts, withFacts } from "../alertFacts.js";

const inv = (o) => ({ year: 2026, month: 11, status: "closed", isOverdue: true, daysOverdue: 10, dueDate: "2026-11-17", totalCents: 31576, currency: "BRL", ...o });
const open = inv({ month: 12, status: "open", isOverdue: false, daysOverdue: null, dueDate: "2026-12-17", totalCents: 52941 });
const entry = (o = {}) => ({ card: { id: 2 }, focus: inv({ isOverdue: false, daysOverdue: null }), open, overdue: [inv()], ...o });
const overdueAlert = { id: "overdue:2:2026-11", kind: "overdue", cardId: 2 };

describe("alertFacts (TI.90)", () => {
  it("vencida: Valor · Venceu · fatura seguinte, como na prancha", () => {
    expect(alertFacts(overdueAlert, entry(), "2026-11-27")).toEqual([
      { label: "Valor", value: "R$ 315,76" },
      { label: "Venceu", value: "17/11 (há 10 dias)" },
      { label: "Fatura de dezembro", value: "R$ 529,41 · aberta, vence 17/12" },
    ]);
  });

  it("sem fatura seguinte aberta, a linha dela não aparece (nada inventado)", () => {
    const facts = alertFacts(overdueAlert, entry({ open: null }), "2026-11-27");
    expect(facts.map((f) => f.label)).toEqual(["Valor", "Venceu"]);
  });

  it("valor ausente é '—', nunca R$ 0,00", () => {
    const facts = alertFacts(overdueAlert, entry({ overdue: [inv({ totalCents: null })] }), "2026-11-27");
    expect(facts[0]).toEqual({ label: "Valor", value: "—" });
  });

  it("fechada que vence: 'Vence' com dias que faltam (1 dia no singular)", () => {
    const focus = inv({ isOverdue: false, daysOverdue: null, dueDate: "2026-11-28", month: 11 });
    const facts = alertFacts({ id: "due-soon:2:2026-11", kind: "due-soon", cardId: 2 }, entry({ focus, overdue: [] }), "2026-11-27");
    expect(facts[1]).toEqual({ label: "Vence", value: "28/11 (em 1 dia)" });
  });

  it("aviso sem fatos do tipo (sem limite, termina em) não ganha nenhum", () => {
    expect(alertFacts({ id: "no-limit:2", kind: "no-limit", cardId: 2 }, entry(), "2026-11-27")).toBeNull();
  });

  it("withFacts mantém os fatos que o aviso já traz e só completa os de fatura", () => {
    const own = { id: "limit-check:2", kind: "limit-check", cardId: 2, facts: [{ label: "x", value: "y" }] };
    const out = withFacts([own, overdueAlert], [entry()], "2026-11-27");
    expect(out[0].facts).toEqual([{ label: "x", value: "y" }]);
    expect(out[1].facts).toHaveLength(3);
  });

  it("outro cartão com a mesma fatura não empresta fatos (isolamento por cartão)", () => {
    const out = withFacts([overdueAlert], [entry({ card: { id: 99 } })], "2026-11-27");
    expect(out[0].facts).toBeUndefined();
  });
});
