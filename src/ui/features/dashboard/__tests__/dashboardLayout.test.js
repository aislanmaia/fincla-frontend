import { describe, it, expect } from "vitest";
import { bandForWidth, gridStyles, cellOrder } from "../dashboardLayout.js";

describe("bandForWidth (largura da área de conteúdo)", () => {
  it.each([
    [320, "one"],
    [959, "one"],
    [960, "two"],
    [1535, "two"],
    [1536, "wide"],
    [2560, "wide"],
  ])("%ipx => %s", (w, band) => {
    expect(bandForWidth(w)).toBe(band);
  });
});

describe("gridStyles", () => {
  it("uma coluna: ordem da prancha do celular, sem CSS order (a ordem é a do DOM)", () => {
    expect(cellOrder("one")).toEqual(["invoices", "where", "recent", "rhythm", "upcoming"]);
    const g = gridStyles("one");
    expect(g.root.gridTemplateColumns).toBe("minmax(0, 1fr)");
    expect(g.cell("rhythm").order).toBeUndefined();
  });

  it("telas largas: ordem do DOM = linha de cima, depois a de baixo", () => {
    expect(cellOrder("wide")).toEqual(["rhythm", "where", "recent", "invoices", "upcoming"]);
  });

  it("duas colunas: 2fr + lateral mínima de 320, colunas independentes empilhadas", () => {
    const g = gridStyles("two");
    expect(g.root.gridTemplateColumns).toBe("minmax(0, 2fr) minmax(320px, 1fr)");
    expect(g.root.alignItems).toBe("start");
    expect(g.col).toMatchObject({ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 });
    expect(cellOrder("two")).toEqual({ main: ["rhythm", "recent"], side: ["where", "invoices", "upcoming"] });
  });

  it("telas largas: 12 colunas, 8+4 em cima e 5+4+3 embaixo", () => {
    const g = gridStyles("wide");
    expect(g.root.gridTemplateColumns).toBe("repeat(12, minmax(0, 1fr))");
    const pos = (k) => [g.cell(k).gridColumn, g.cell(k).gridRow];
    expect(pos("rhythm")).toEqual(["1 / 9", "1"]);
    expect(pos("where")).toEqual(["9 / 13", "1"]);
    expect(pos("recent")).toEqual(["1 / 6", "2"]);
    expect(pos("invoices")).toEqual(["6 / 10", "2"]);
    expect(pos("upcoming")).toEqual(["10 / 13", "2"]);
  });

  it("telas largas sem faturas ou sem próximos: a linha de baixo continua somando 12 colunas", () => {
    const row = (present) => {
      const g = gridStyles("wide", present);
      return ["recent", "invoices", "upcoming"].filter((k) => present.includes(k)).map((k) => g.cell(k).gridColumn);
    };
    expect(row(["recent", "invoices"])).toEqual(["1 / 8", "8 / 13"]);
    expect(row(["recent", "upcoming"])).toEqual(["1 / 8", "8 / 13"]);
    expect(row(["recent"])).toEqual(["1 / 13"]);
  });
});
