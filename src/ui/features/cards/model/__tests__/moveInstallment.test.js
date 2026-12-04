import { describe, it, expect } from "vitest";
import { movePreview, paidInvoiceEffects, moveDestinations, followingDescription } from "../moveInstallment.js";

const nov = { year: 2026, month: 11 };
const dez = { year: 2026, month: 12 };
const BEFORE = {
  "2026-10": { cents: 116430, status: "paid", paidDate: "2026-11-07", paidAccountId: "a1", reconciled: false },
  "2026-11": { cents: 163825, status: "open" },
  "2026-12": { cents: 120117, status: "forecast" },
  "2027-01": { cents: 120117, status: "forecast" },
};
const notebook = (n, invoice) => ({ n, cents: 48990, invoice });

describe("N36 prévia de mover parcela", () => {
  it("Só esta: nov 1.638,25 → 1.148,35; dez (prevista, antes 1.201,17) → 1.691,07", () => {
    const p = movePreview({ n: 3, scope: "single", origin: nov, target: dez, seriesInstallments: [notebook(3, nov), notebook(4, dez)], before: BEFORE });
    expect(p.disabled).toBe(false);
    expect(p.rows.map((r) => [r.key, r.beforeCents, r.afterCents, r.status])).toEqual([
      ["2026-11", 163825, 114835, "open"],
      ["2026-12", 120117, 169107, "forecast"],
    ]);
  });
  it("Esta e as próximas: as faturas do meio perdem e ganham parcela do mesmo valor e NÃO aparecem (só a origem e a última mudam)", () => {
    const series = [notebook(3, nov), notebook(4, dez), notebook(5, { year: 2027, month: 1 })];
    const p = movePreview({ n: 3, scope: "following", origin: nov, target: dez, seriesInstallments: series, before: BEFORE });
    // nov perde a #3; dez perde a #4 e ganha a #3 (líquido 0); jan perde a #5 e ganha a #4 (líquido 0); fev ganha a #5
    expect(p.rows.map((r) => [r.key, r.deltaCents])).toEqual([["2026-11", -48990], ["2027-02", 48990]]);
    expect(p.rows.some((r) => r.beforeCents === r.afterCents && r.beforeCents != null)).toBe(false);
    expect(p.rows[0].afterCents).toBe(114835);
    expect(p.rows[1].beforeCents).toBeNull();
    expect(p.rows[1].afterCents).toBeNull();
  });
  it("Notebook em 10x, 'Esta e as próximas' da 3ª: só a origem e a última fatura mudam", () => {
    const m = (i) => ({ year: 2026 + Math.floor((i - 1) / 12), month: ((i - 1) % 12) + 1 });
    const series = Array.from({ length: 8 }, (_, k) => notebook(3 + k, m(11 + k)));
    const p = movePreview({ n: 3, scope: "following", origin: nov, target: dez, seriesInstallments: series, before: {} });
    expect(p.rows.map((r) => r.key)).toEqual(["2026-11", "2027-07"]);
    expect(p.rows.map((r) => r.deltaCents)).toEqual([-48990, 48990]);
  });
  it("earlier installments stay; moving back works", () => {
    const series = [notebook(2, { year: 2026, month: 10 }), notebook(3, nov)];
    const p = movePreview({ n: 3, scope: "following", origin: nov, target: { year: 2026, month: 10 }, seriesInstallments: series, before: BEFORE });
    expect(p.rows.map((r) => r.key)).toEqual(["2026-10", "2026-11"]);
  });
  it("target = origin disables the button", () => {
    expect(movePreview({ n: 3, scope: "single", origin: nov, target: nov, seriesInstallments: [notebook(3, nov)], before: BEFORE })).toMatchObject({ disabled: true, rows: [] });
  });
  it("an unknown 'before' stays unknown (never 0)", () => {
    const p = movePreview({ n: 3, scope: "single", origin: nov, target: dez, seriesInstallments: [notebook(3, nov)], before: { "2026-11": { cents: null, status: "open" } } });
    expect(p.rows[0].afterCents).toBeNull();
    expect(p.rows[1].afterCents).toBeNull();
  });
});

describe("N36a mexer em fatura paga", () => {
  it("massa: Notebook 2/10 de out/26 (paga) para nov/26: 1.164,30 → 674,40; saldo +R$ 489,90 desde 07/11; nov 2.128,15", () => {
    const p = movePreview({
      n: 2, scope: "single", origin: { year: 2026, month: 10 }, target: nov,
      seriesInstallments: [notebook(2, { year: 2026, month: 10 })], before: BEFORE, accountName: "Conta Itaú", currency: "BRL",
    });
    expect(p.rows.map((r) => [r.key, r.beforeCents, r.afterCents])).toEqual([["2026-10", 116430, 67440], ["2026-11", 163825, 212815]]);
    expect(p.effects).toEqual([{
      key: "2026-10",
      lines: [
        "A fatura de outubro (paga) passa a somar R$ 674,40.",
        "O saldo da conta Conta Itaú muda +R$ 489,90 desde 07/11.",
      ],
    }]);
  });
  it("entering a paid invoice lowers the balance; reconciled adds the warning", () => {
    const before = { ...BEFORE, "2026-10": { ...BEFORE["2026-10"], reconciled: true } };
    const e = paidInvoiceEffects({ deltas: { "2026-10": 48990 }, before, accountName: "Itaú", currency: "BRL" });
    expect(e[0].lines).toEqual([
      "A fatura de outubro (paga) passa a somar R$ 1.654,20.",
      "O saldo da conta Itaú muda −R$ 489,90 desde 07/11.",
      "A fatura de outubro foi conciliada com a do banco e deixa de bater.",
    ]);
  });
  it("only paid invoices have effects; no net change, no effect; delete uses the same effects", () => {
    expect(paidInvoiceEffects({ deltas: { "2026-11": -100 }, before: BEFORE, accountName: "x", currency: "BRL" })).toEqual([]);
    expect(paidInvoiceEffects({ deltas: { "2026-10": 0 }, before: BEFORE, accountName: "x", currency: "BRL" })).toEqual([]);
    expect(paidInvoiceEffects({ deltas: { "2026-10": -48990 }, before: BEFORE, accountName: "x", currency: "BRL" })[0].lines[0]).toBe("A fatura de outubro (paga) passa a somar R$ 674,40.");
  });
  it("without any account name the balance line still shows (never disappears), just without the name", () => {
    expect(paidInvoiceEffects({ deltas: { "2026-10": -48990 }, before: BEFORE, accountName: null, currency: "BRL" })[0].lines[1]).toBe("O saldo da conta muda +R$ 489,90 desde 07/11.");
  });
  it("each paid invoice uses its own account; null account → the card's account", () => {
    const before = {
      "2026-09": { cents: 5000, status: "paid", paidDate: "2026-10-07", paidAccountId: "A" },
      "2026-10": { cents: 6000, status: "paid", paidDate: "2026-11-07", paidAccountId: "B" },
      "2026-08": { cents: 4000, status: "paid", paidDate: "2026-09-07", paidAccountId: null },
    };
    const e = paidInvoiceEffects({ deltas: { "2026-08": -100, "2026-09": -100, "2026-10": 200 }, before, accountNames: { A: "Itaú", B: "Nubank", C: "Conta do cartão" }, cardAccountId: "C", currency: "BRL" });
    expect(e.map((x) => x.lines[1])).toEqual([
      "O saldo da conta Conta do cartão muda +R$ 1,00 desde 07/09.",
      "O saldo da conta Itaú muda +R$ 1,00 desde 07/10.",
      "O saldo da conta Nubank muda −R$ 2,00 desde 07/11.",
    ]);
  });
  it("movePreview forwards the per-invoice accounts", () => {
    const p = movePreview({ n: 3, scope: "single", origin: { year: 2026, month: 10 }, target: { year: 2026, month: 9 }, seriesInstallments: [{ n: 3, cents: 1000, invoice: { year: 2026, month: 10 } }],
      before: { "2026-09": { cents: 5000, status: "paid", paidDate: "2026-10-07", paidAccountId: "A" }, "2026-10": { cents: 6000, status: "paid", paidDate: "2026-11-07", paidAccountId: "B" } },
      accountNames: { A: "Itaú", B: "Nubank" }, currency: "BRL" });
    expect(p.effects.map((x) => x.lines[1])).toEqual(["O saldo da conta Itaú muda −R$ 10,00 desde 07/10.", "O saldo da conta Nubank muda +R$ 10,00 desde 07/11."]);
  });
  it("unknown total of the paid invoice: no invented value", () => {
    const e = paidInvoiceEffects({ deltas: { "2026-10": -1 }, before: { "2026-10": { cents: null, status: "paid", paidDate: "2026-11-07" } }, accountName: "x", currency: "BRL" });
    expect(e[0].lines[0]).toBe("A fatura de outubro (paga) passa a somar —.");
  });
});

describe("destinos do mover (D-7)", () => {
  const c = (year, month, status, extra = {}) => ({ year, month, status, dueDate: `${year}-${String(month).padStart(2, "0")}-17`, ...extra });
  const unpaid = [c(2026, 10, "overdue"), c(2026, 11, "closed"), c(2026, 12, "open"), c(2027, 1, "forecast"), c(2027, 2, "forecast"), c(2027, 3, "forecast"), c(2027, 4, "forecast")];
  const paid = [c(2026, 8, "paid", { paidDate: "2026-09-07" }), c(2026, 9, "paid", { paidDate: "2026-10-07" })];
  it("group 1: oldest unpaid up to the open one + 3 next; group 2: paid, most recent first", () => {
    const d = moveDestinations({ candidates: [...paid, ...unpaid], today: "2026-11-27" });
    expect(d.groups[0].title).toBeNull();
    expect(d.groups[0].options.map((o) => o.label)).toEqual([
      "Outubro · vencida", "Novembro · fechada", "Dezembro · vence 17/12", "Janeiro/27 · vence 17/01", "Fevereiro/27 · vence 17/02", "Março/27 · vence 17/03",
    ]);
    expect(d.groups[1].title).toBe("Faturas anteriores (pagas)");
    expect(d.groups[1].options.map((o) => o.label)).toEqual(["Setembro · paga em 07/10", "Agosto · paga em 07/09"]);
  });
  it("paid group is capped at 24; empty group disappears", () => {
    const many = Array.from({ length: 30 }, (_, i) => c(2024 + Math.floor(i / 12), (i % 12) + 1, "paid", { paidDate: "2025-01-01" }));
    expect(moveDestinations({ candidates: many }).groups[0].options).toHaveLength(24);
    expect(moveDestinations({ candidates: unpaid }).groups).toHaveLength(1);
  });
  it("no open invoice: from the first unpaid on", () => {
    expect(moveDestinations({ candidates: [c(2026, 12, "forecast"), c(2027, 1, "forecast")] }).groups[0].options).toHaveLength(2);
  });
  it("D2: ano no rótulo quando não é o ano corrente ou quando o mês se repete; ordem cronológica", () => {
    const candidates = [
      c(2026, 12, "open"), c(2027, 1, "forecast"), c(2027, 2, "forecast"), c(2027, 3, "forecast"),
      c(2026, 3, "paid", { paidDate: "2026-03-14" }), c(2026, 1, "paid", { paidDate: "2026-01-14" }), c(2025, 1, "paid", { paidDate: "2025-01-14" }),
      c(2026, 11, "paid", { paidDate: "2026-11-14" }),
    ];
    const d = moveDestinations({ candidates, today: "2026-12-04" });
    expect(d.groups[0].options.map((o) => o.label)).toEqual(["Dezembro · vence 17/12", "Janeiro/27 · vence 17/01", "Fevereiro/27 · vence 17/02", "Março/27 · vence 17/03"]);
    expect(d.groups[1].options.map((o) => o.label)).toEqual(["Novembro · paga em 14/11", "Março/26 · paga em 14/03", "Janeiro/26 · paga em 14/01", "Janeiro/25 · paga em 14/01"]);
    const all = d.groups.flatMap((g) => g.options.map((o) => o.label));
    expect(new Set(all).size).toBe(all.length);
    expect(d.groups[0].options.map((o) => o.key)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
    expect(d.groups[1].options.map((o) => o.key)).toEqual(["2026-11", "2026-03", "2026-01", "2025-01"]);
  });
  it("'following' description names the new last invoice", () => {
    expect(followingDescription({ lastInvoice: { year: 2027, month: 6 }, origin: nov, target: dez })).toBe("Esta e as seguintes andam juntas; a última passa para a de jul/27.");
  });
});

describe("N36a sinal do saldo: o que entra na fatura paga derruba o saldo, o que sai sobe", () => {
  const PAID_NOV = { "2026-11": { cents: 134753, status: "paid", paidDate: "2026-11-14", paidAccountId: "c1" }, "2026-12": { cents: 182148, status: "open" } };
  const names = { c1: "Conta corrente" };
  it("Notebook 3/10 da aberta de dezembro para a paga de novembro: soma 1.837,43 e o saldo muda −R$ 489,90 desde 14/11", () => {
    const p = movePreview({ n: 3, scope: "single", origin: dez, target: nov, seriesInstallments: [notebook(3, dez)], before: PAID_NOV, accountNames: names, currency: "BRL" });
    expect(p.effects).toEqual([{ key: "2026-11", lines: ["A fatura de novembro (paga) passa a somar R$ 1.837,43.", "O saldo da conta Conta corrente muda −R$ 489,90 desde 14/11."] }]);
  });
  it("a mesma parcela voltando da paga de novembro para a aberta de dezembro: soma 857,63 e o saldo muda +R$ 489,90", () => {
    const p = movePreview({ n: 3, scope: "single", origin: nov, target: dez, seriesInstallments: [notebook(3, nov)], before: PAID_NOV, accountNames: names, currency: "BRL" });
    expect(p.effects).toEqual([{ key: "2026-11", lines: ["A fatura de novembro (paga) passa a somar R$ 857,63.", "O saldo da conta Conta corrente muda +R$ 489,90 desde 14/11."] }]);
  });
  it("entre duas pagas: uma linha de saldo por fatura, − na que recebe e + na que perde", () => {
    const before = { "2026-10": { cents: 100000, status: "paid", paidDate: "2026-10-14", paidAccountId: "c1" }, "2026-11": PAID_NOV["2026-11"] };
    const p = movePreview({ n: 3, scope: "single", origin: { year: 2026, month: 10 }, target: nov, seriesInstallments: [notebook(3, { year: 2026, month: 10 })], before, accountNames: names, currency: "BRL" });
    expect(p.effects.map((e) => [e.key, e.lines[1]])).toEqual([
      ["2026-10", "O saldo da conta Conta corrente muda +R$ 489,90 desde 14/10."],
      ["2026-11", "O saldo da conta Conta corrente muda −R$ 489,90 desde 14/11."],
    ]);
  });
});
