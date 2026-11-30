import { describe, expect, it } from "vitest";
import { categorySlug, nextSearchForFilters } from "../transactionsUrlSync.js";

describe("categorySlug", () => {
  it("junta ids por vírgula; vazio vira string vazia", () => {
    expect(categorySlug(["a", "b"])).toBe("a,b");
    expect(categorySlug(["a"])).toBe("a");
    expect(categorySlug([])).toBe("");
    expect(categorySlug(undefined)).toBe("");
  });
});

describe("nextSearchForFilters", () => {
  const base = { cats: ["c1"], period: "custom", customFrom: "2026-11-01", customTo: "2026-11-30" };
  const url = { fc_category: "c1", fc_from: "2026-11-01", fc_to: "2026-11-30", other: "x" };

  it("já em sincronia: devolve null (nada a gravar)", () => {
    expect(nextSearchForFilters(url, base)).toBeNull();
  });
  it("categoria trocada: atualiza e preserva o resto", () => {
    expect(nextSearchForFilters(url, { ...base, cats: ["c2"] })).toEqual({ ...url, fc_category: "c2" });
  });
  it("categoria removida: tira o parâmetro", () => {
    const { fc_category, ...rest } = url;
    expect(nextSearchForFilters(url, { ...base, cats: [] })).toEqual(rest);
  });
  it("sem categoria no filtro e na URL: null", () => {
    expect(nextSearchForFilters({}, { ...base, cats: [] })).toBeNull();
  });
  it("categoria ativa e ausente da URL: grava", () => {
    expect(nextSearchForFilters({}, base)).toEqual({ fc_category: "c1" });
  });
  it("período do link alterado para outro intervalo: atualiza o par", () => {
    expect(nextSearchForFilters(url, { ...base, customFrom: "2026-10-01", customTo: "2026-10-31" }))
      .toEqual({ ...url, fc_from: "2026-10-01", fc_to: "2026-10-31" });
  });
  it("período do link trocado por um preset: tira o par", () => {
    expect(nextSearchForFilters(url, { ...base, period: "mes-ant", customFrom: "", customTo: "" }))
      .toEqual({ fc_category: "c1", other: "x" });
  });
  it("período que NÃO veio do link nunca ganha fc_from/fc_to", () => {
    const { fc_from, fc_to, ...noPeriod } = url;
    expect(nextSearchForFilters(noPeriod, base)).toBeNull();
  });
  it("janela relativa (rel) com datas: acompanha como intervalo", () => {
    expect(nextSearchForFilters(url, { ...base, period: "rel", customFrom: "2026-09-01", customTo: "2026-11-30" }))
      .toEqual({ ...url, fc_from: "2026-09-01", fc_to: "2026-11-30" });
  });

  it("tipo, situação e conta: ficam enquanto ativos e saem com o filtro", () => {
    const withLink = { ...url, fc_type: "expense", fc_status: "paid", fc_account: "a1,a2" };
    const filters = { ...base, type: "despesa", settlement: "pagas", accountSel: ["a1", "a2"] };
    expect(nextSearchForFilters(withLink, filters)).toBeNull();
    expect(nextSearchForFilters(withLink, { ...filters, type: "todos" })).toEqual((({ fc_type, ...r }) => r)(withLink));
    expect(nextSearchForFilters(withLink, { ...filters, settlement: "todas" })).toEqual((({ fc_status, ...r }) => r)(withLink));
    expect(nextSearchForFilters(withLink, { ...filters, accountSel: [] })).toEqual((({ fc_account, ...r }) => r)(withLink));
    expect(nextSearchForFilters(url, { ...base, type: "receita" })).toEqual({ ...url, fc_type: "income" });
    expect(nextSearchForFilters(url, { ...base, settlement: "a-pagar", accountSel: ["x"] })).toEqual({ ...url, fc_status: "to_pay", fc_account: "x" });
  });
});
