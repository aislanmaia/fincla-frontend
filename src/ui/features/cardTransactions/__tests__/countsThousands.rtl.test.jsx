/** @vitest-environment jsdom */
/* G3-P-08 (fincla-api#534): as contagens do ledger do cartão levam o separador de milhar — o ledger vive de
   contagens grandes. Componentes reais; o teste lê o texto que se vê. */
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LedgerSummaryRow } from "../LedgerMobileBars.jsx";

afterEach(cleanup);
const text = () => document.body.textContent.replace(/\s+/g, " ");
const noop = () => {};
const SUMMARY = { total_transactions: 1235, by_currency: [{ currency: "BRL", amount: "10.00" }], breakdown: { by_category: [] } };

describe("ledger do cartão — contagens com milhar", () => {
  it("linha de resumo do celular: '1.235 lançamentos'", () => {
    render(<LedgerSummaryRow summary={SUMMARY} loading={false} error={null} onOpen={noop} />);
    expect(text()).toContain("1.235 lançamentos");
    expect(text()).not.toContain("1235");
  });

});

/* QA display-and-pagination BUG-03 (varredura): a recategorização do ledger e a aba Fatura ainda escreviam
   contagens cruas ("1235 lançamentos selecionados", "1050 de 1050 lançamentos"). */
describe("ledger — contagens restantes com milhar", () => {
  it("Categorizar: '1.235 lançamentos selecionados' e '1.001 estornos ficam de fora'", async () => {
    const { CategorizeDialog } = await import("../LedgerDialogs.jsx");
    const rows = [
      ...Array.from({ length: 1235 }, (_, i) => ({ id: `e${i}`, type: "expense" })),
      ...Array.from({ length: 1001 }, (_, i) => ({ id: `r${i}`, type: "refund" })),
    ];
    render(<CategorizeDialog rows={rows} categories={[]} onSubmit={noop} onClose={noop} />);
    expect(text()).toContain("1.235 lançamentos selecionados");
    expect(text()).toContain("1.001 estornos ficam de fora");
    expect(text()).not.toMatch(/\b1235\b|\b1001\b/);
  });
});
