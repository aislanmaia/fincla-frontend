import { describe, expect, it } from "vitest";

import { HOME_BLOCKS, blocksOf, homeArrangement, homeBandOf, showcaseAreaFromViewport, showcasePerPage } from "../layout.js";

describe("largura → faixa (N42), sem ResizeObserver", () => {
  it.each([
    [767, "mobile"], [768, "tablet"], [959, "tablet"], [960, "desktop"],
    [1535, "desktop"], [1536, "three-columns"], [2239, "three-columns"], [2240, "two-bands"],
  ])("%i → %s", (width, band) => expect(homeBandOf(width)).toBe(band));

  it("largura que não é número cai na faixa do computador (nunca quebra a tela)", () => {
    for (const w of [undefined, null, NaN, 0]) expect(homeBandOf(w)).toBe("desktop");
  });
});

describe("arrumação por faixa: o conjunto de blocos é o mesmo", () => {
  it.each(["tablet", "desktop", "three-columns", "two-bands"])("%s tem os %i blocos, cada um uma vez", (band) => {
    const blocks = blocksOf(homeArrangement(band));
    expect([...blocks].sort()).toEqual([...HOME_BLOCKS].sort());
    expect(new Set(blocks).size).toBe(HOME_BLOCKS.length);
  });

  it("celular (TI.03, TI.11, TI.21, TI.56, TI.20, TI.66, TI.71): resumo em linha, carteira, fatura, avisos, parcelas, compras; os tiles vivem na folha do total", () => {
    const a = homeArrangement("mobile");
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0].cells).toEqual(["payable", "wallet", "focused", "attention", "upcoming", "recent"]);
    expect(a.rows[0].gap).toBe(8);
  });

  it("computador: 3 colunas em cima e, embaixo, 380 (carteira + últimas compras) ao lado de fatura + parcelas", () => {
    const a = homeArrangement("desktop");
    expect(a.rows[0]).toMatchObject({ kind: "grid", template: "minmax(0,1.9fr) minmax(0,0.9fr) minmax(0,1.5fr)", gap: 14 });
    expect(a.rows[0].cells).toEqual(["payable", "tiles", "attention"]);
    expect(a.rows[1].columns.map((c) => [c.width ?? c.flex, c.blocks])).toEqual([[380, ["wallet", "recent"]], [1, ["focused", "upcoming"]]]);
  });

  it("1920 (três colunas): 380 · fluida · 480, com o resumo no topo da direita e os tiles sob os avisos", () => {
    const a = homeArrangement("three-columns");
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0].columns.map((c) => [c.width ?? c.flex, c.blocks])).toEqual([[380, ["wallet", "recent"]], [1, ["focused", "upcoming"]], [480, ["payable", "attention", "tiles"]]]);
  });

  it("2560 (duas faixas): carteira · fatura (1,6) · resumo+avisos; depois parcelas (1,6) · compras · tiles (380)", () => {
    const a = homeArrangement("two-bands");
    expect(a.rows.map((r) => r.columns.map((c) => [c.width ?? c.flex, c.blocks]))).toEqual([
      [[380, ["wallet"]], [1.6, ["focused"]], [1, ["payable", "attention"]]],
      [[1.6, ["upcoming"]], [1, ["recent"]], [380, ["tiles"]]],
    ]);
  });
});

describe("vitrine: cartões por página (N41) a partir da janela", () => {
  it("a área da grade sai da janela (menos insets e pad da SPEC) quando ainda não há medida", () => {
    expect(showcaseAreaFromViewport(1440, 900)).toEqual({ areaWidth: 1244, areaHeight: 732 });
    expect(showcaseAreaFromViewport(1920, 1080)).toEqual({ areaWidth: 1724, areaHeight: 912 });
    expect(showcaseAreaFromViewport(2560, 1080)).toEqual({ areaWidth: 2364, areaHeight: 912 });
  });

  it("1440 → 12, 1920 → 15, 2560 → 18 por página", () => {
    expect(showcasePerPage(showcaseAreaFromViewport(1440, 900))).toBe(12);
    expect(showcasePerPage(showcaseAreaFromViewport(1920, 1080))).toBe(15);
    expect(showcasePerPage(showcaseAreaFromViewport(2560, 1080))).toBe(18);
  });

  it("medida real (largura e altura > 0) vale sobre a janela; zero (jsdom) cai na janela", () => {
    expect(showcasePerPage({ areaWidth: 0, areaHeight: 0 }, showcaseAreaFromViewport(1440, 900))).toBe(12);
    expect(showcasePerPage({ areaWidth: 1244, areaHeight: 1000 }, showcaseAreaFromViewport(1440, 900))).toBe(16);
  });
});

describe("grade da vitrine", () => {
  it("1440 e 900 de altura: 4 colunas × 3 linhas = 12 por página", async () => {
    const { showcaseGrid } = await import("../layout.js");
    expect(showcaseGrid(showcaseAreaFromViewport(1440, 900))).toEqual({ perPage: 12, cols: 4, rows: 3 });
    expect(showcaseGrid({ areaWidth: 0, areaHeight: 0 }, showcaseAreaFromViewport(2560, 1080))).toEqual({ perPage: 18, cols: 6, rows: 3 });
  });
});
