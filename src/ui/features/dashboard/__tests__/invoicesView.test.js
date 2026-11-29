import { describe, expect, it } from "vitest";
import { buildEntries, describeEntry } from "../invoicesView.js";

const card = { id: 1, public_id: "00000000-0000-4000-8000-000000000001", description: "Viagem", last4: "1093", currency: "BRL", color: "#2563EB", credit_limit: 3000, available_limit: 2000, limit_usage_percent: 10 };
const inv = (over) => ({ month: "2026-11", due_date: "2026-12-02", closing_date: "2026-11-25", status: "closed", is_overdue: false, paid_date: null, total_amount: 100, ...over });

describe("buildEntries", () => {
  it("entre a fatura do mês anterior NÃO paga e a do mês corrente, vence a de menor vencimento", () => {
    const [e] = buildEntries([{ card, invoices: [
      inv({ month: "2026-12", status: "open", due_date: "2026-12-30", total_amount: 50 }),
      inv({ month: "2026-10", due_date: "2026-11-02", is_overdue: true, total_amount: 700 }),
      inv({ month: "2026-11", due_date: "2026-12-02", total_amount: 312.9 }),
    ] }]);
    expect(e).toMatchObject({ year: 2026, month: 10, amount: 700, dueDate: "2026-11-02" });
  });

  it("a anterior já paga cede lugar à do mês corrente", () => {
    const [e] = buildEntries([{ card, invoices: [inv({ month: "2026-10", status: "paid", due_date: "2026-11-02" }), inv({ month: "2026-11", total_amount: 312.9 })] }]);
    expect(e).toMatchObject({ month: 11, amount: 312.9 });
  });
});

describe("nomes repetidos", () => {
  it("dois cartões com a mesma descrição ganham o final do cartão no nome curto; descrições únicas ficam como estão", () => {
    const other = { ...card, id: 2, last4: "2222" };
    const third = { ...card, id: 3, description: "Loja", last4: "3333" };
    const reads = [card, other, third].map((c) => ({ card: c, invoices: [inv({})] }));
    expect(buildEntries(reads).map((e) => e.shortName)).toEqual(["Loja", "Viagem •• 1093", "Viagem •• 2222"]);
  });
});

describe("describeEntry", () => {
  const entry = (over) => buildEntries([{ card, invoices: [inv(over)] }])[0];
  it("vencida sem data de fechamento diz só 'Vencida', sem 'Fechada em' vazio", () => {
    const d = describeEntry(entry({ closing_date: null, is_overdue: true, due_date: "2026-11-20" }), "2026-11-27");
    expect(d.chip.text).toBe("Vencida");
    expect(d.status).toBe("Vencida");
    expect(d.status).not.toMatch(/Fechada em\s*$/);
  });
  it("fechada sem data de fechamento diz só 'Fechada'", () => {
    expect(describeEntry(entry({ closing_date: null }), "2026-11-27").status).toBe("Fechada");
  });
});
