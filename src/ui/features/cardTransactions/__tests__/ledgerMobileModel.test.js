import { describe, expect, it } from "vitest";

import { categoryShares, filterNoticeText, filtersChipLabel, mobileRowMeta, recorteSentence } from "../ledgerModel.js";

const part = (n, total) => [{ installment_number: n, total_installments: total, amount: "10.00", due_date: "2026-12-07", purchase_date: "2026-10-20" }];
const cash = { id: 1, date: "2026-11-27T12:00:00", installment_info: null, type: "expense", value: "71.82", invoice: { month: 11 } };

describe("EC.09: a meta da linha do celular", () => {
  it("à vista: 'Crédito à vista · {dd mmm.}' com a data da compra", () => {
    expect(mobileRowMeta(cash)).toBe("Crédito à vista · 27 nov.");
  });
  it("parcelada: '{n}/{N} · faltam {k}' (a data da compra não aparece; 'última' e 'falta 1' como no computador)", () => {
    expect(mobileRowMeta({ ...cash, installment_info: part(3, 10) })).toBe("3/10 · faltam 7");
    expect(mobileRowMeta({ ...cash, installment_info: part(9, 10) })).toBe("9/10 · falta 1");
    expect(mobileRowMeta({ ...cash, installment_info: part(10, 10) })).toBe("10/10 · última");
  });
  it("busca em várias faturas diz de qual é; estorno e 'movida' entram como no Status do computador", () => {
    expect(mobileRowMeta(cash, { showInvoice: true })).toBe("Crédito à vista · 27 nov. · Fatura de novembro");
    expect(mobileRowMeta({ ...cash, type: "refund" })).toBe("Crédito à vista · 27 nov. · Estorno");
    expect(mobileRowMeta(cash, { movedMonth: 12 })).toBe("Crédito à vista · 27 nov. · Movida para dezembro");
  });
});

describe("EC.12/EC.14/EC.16: textos da folha do resumo", () => {
  it("frase da folha com o recorte, o total e a contagem (milhar com ponto)", () => {
    expect(recorteSentence({ recorte: "Fatura de novembro", total: "R$ 1.638,25", count: 9 })).toBe("Fatura de novembro · R$ 1.638,25 · 9 lançamentos. Toque numa categoria ou semana para ver os lançamentos.");
    expect(recorteSentence({ recorte: "Fatura de novembro", total: "R$ 5,00", count: 1235 })).toContain("· 1.235 lançamentos.");
    expect(recorteSentence({ recorte: "Fatura de novembro", total: "R$ 5,00", count: 1 })).toContain("· 1 lançamento.");
  });
  it("porcentagem por categoria sobre o total do recorte, arredondada; zero conhecido é 0%", () => {
    const rows = [{ name: "A", cents: 50900 }, { name: "B", cents: 48990 }, { name: "C", cents: 0 }];
    expect(categoryShares(rows)).toEqual({ A: 51, B: 49, C: 0 });
    expect(categoryShares([{ name: "A", cents: 0 }])).toEqual({ A: 0 });
  });
  it("aviso pós-toque: categoria e semana (T138)", () => {
    expect(filterNoticeText({ category: "Alimentação" })).toBe("Mostrando só Alimentação");
    expect(filterNoticeText({ weekLabel: "02–08/11" })).toBe("Mostrando só a semana 02–08/11");
  });
  it("chip 'Filtros' leva ' · {n}' só com filtros ativos", () => {
    expect(filtersChipLabel(0)).toBe("Filtros");
    expect(filtersChipLabel(2)).toBe("Filtros · 2");
  });
});
