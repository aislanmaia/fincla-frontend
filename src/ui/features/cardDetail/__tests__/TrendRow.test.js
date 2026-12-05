import { describe, expect, it } from "vitest";

import { trendDelta, trendRows } from "../TrendRow.jsx";

const plain = (t) => t?.replace(/\s/g, " ");

describe("trendDelta (Owner 05/12): variação contra a fatura anterior, nunca palavra solta", () => {
  it.each([
    // caiu em relação ao mês passado: antes dizia "sobe" (média dos 4 mais antigos), agora diz que caiu
    [[0, 0, 0, 0, 90000, 60000], "↓ 33% vs nov"],
    [[4500, 5200, 4800, 4000, 1500, 10000], "↑ 567% vs nov"],
    // queda sem palavra antes (linha em branco): agora sempre diz
    [[3000, 2500, 3500, 3000, 3200, 1000], "↓ 69% vs nov"],
    [[0, 0, 48990, 48990, 48990, 48990], "igual a nov"],
    // apareceu agora
    [[0, 0, 0, 0, 0, 12000], "nova"],
    // já teve gasto antes, só faltou na fatura anterior: não é "nova" (achado em produção, 05/12)
    [[0, 0, 0, 9000, 0, 13250], "não teve em nov"],
  ])("%j → %s", (values, delta) => {
    expect(trendDelta(values, 11)).toBe(delta);
  });

  it("fatura anterior desconhecida (null): não compara", () => {
    expect(trendDelta([1, 2, 3, 4, null, 6], 11)).toBeNull();
  });
});

describe("trendRows: categorias da fatura × category_breakdown do histórico", () => {
  const history = [
    { year: 2026, month: 6, category_breakdown: { Alimentação: 450 } },
    { year: 2026, month: 7, category_breakdown: { Alimentação: 520 } },
    { year: 2026, month: 8, category_breakdown: { Alimentação: 480, Moradia: 274.17 } },
    { year: 2026, month: 9, category_breakdown: { Alimentação: 400 } },
    { year: 2026, month: 10, category_breakdown: { Alimentação: 150 } },
    { year: 2026, month: 11, category_breakdown: { Alimentação: 1000, Moradia: 274.17 } },
  ];
  const cats = [{ name: "Alimentação", color: "#059669" }, { name: "Moradia", color: "#6B7280" }];

  it("seis meses por categoria; mês sem a categoria vale 0 conhecido (a fatura existe) e fatura ausente fica null", () => {
    const rows = trendRows({ history, categories: cats, selected: { year: 2026, month: 11 } });
    expect(rows[0].values).toEqual([45000, 52000, 48000, 40000, 15000, 100000]);
    expect(rows[1].values).toEqual([0, 0, 27417, 0, 0, 27417]);
    expect(rows[0].delta).toBe("↑ 567% vs out");
    expect(rows[0].amount).toBeNull(); // sem moeda não formata

    const withMoney = trendRows({ history, categories: cats, selected: { year: 2026, month: 11 }, currency: "BRL" });
    expect(plain(withMoney[0].amount)).toBe("R$ 1.000,00");
    expect(withMoney[1].delta).toBe("não teve em out"); // Moradia teve em agosto: não é "nova"
  });

  it("sem histórico o bloco some (lista vazia)", () => {
    expect(trendRows({ history: [], categories: cats, selected: { year: 2026, month: 11 } })).toEqual([]);
  });
});
