import { describe, expect, it } from "vitest";
import { transactionsHref, transactionsNavForRange, transactionsNavOpts } from "../overviewAlertsView.js";

describe("transactionsNavForRange", () => {
  it("leva a categoria e o início e o fim do intervalo, nessa forma", () => {
    expect(transactionsNavForRange({ start: "2026-03-01", end: "2026-03-31" }, "tag-9")).toEqual({
      filterCat: "tag-9",
      txFrom: "2026-03-01",
      txTo: "2026-03-31",
    });
  });

  it("transactionsNavOpts (aviso) continua igual: período do aviso, não o do seletor", () => {
    expect(transactionsNavOpts({ period_start: "2026-04-01", period_end: "2026-04-30" }, "tag-1")).toEqual({
      filterCat: "tag-1",
      txFrom: "2026-04-01",
      txTo: "2026-04-30",
    });
  });
});

describe("transactionsHref", () => {
  it("monta o endereço real dos Lançamentos com categoria e período (abre em nova aba)", () => {
    const opts = transactionsNavForRange({ start: "2026-03-01", end: "2026-03-31" }, "tag-9");
    expect(transactionsHref(opts)).toBe("/transactions?fc_category=tag-9&fc_from=2026-03-01&fc_to=2026-03-31");
  });

  it("período inválido (fim antes do início) não vai para o endereço, como no clique", () => {
    const opts = transactionsNavForRange({ start: "2026-04-30", end: "2026-04-01" }, "tag-9");
    expect(transactionsHref(opts)).toBe("/transactions?fc_category=tag-9");
  });
});
