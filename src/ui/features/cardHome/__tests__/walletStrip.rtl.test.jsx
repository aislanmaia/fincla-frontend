// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { toInvoice } from "../../cards/model/invoiceStatus.js";
import { WalletCardArt } from "../WalletCardArt.jsx";
import { loja, principal, travel } from "./homeMass.js";

/**
 * BUG-01 (G6): a faixa superior (52) da carteira leva nome, final, meta e, à direita, a etiqueta + o valor (TI.23–TI.28). A etiqueta é a
 * CURTA da prancha ("Vencida", "Aberta"...), não a frase da situação ("Vencida há 10 dias"): com a frase, o nome ficava com 0 px.
 */
afterEach(cleanup);
const TODAY = "2026-12-03";
const focusOf = (raw) => toInvoice({ year: 2026, month: 11, items_count: 3, total_amount: "315.76", ...raw }, "BRL", { today: TODAY });
const strip = (entry) => {
  const { container } = render(<div style={{ position: "relative" }}><WalletCardArt entry={entry} today={TODAY} /></div>);
  return container;
};
const pillOf = (c) => c.querySelector("[data-status]");

describe("faixa superior da carteira (TI.27, TI.26)", () => {
  it.each([
    ["vencida", { status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-16", due_date: "2026-11-23" }, "Vencida"],
    ["fechada", { status: "open", closing_date: "2026-12-01", due_date: "2026-12-08" }, "Fechada"],
    ["aberta", { status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }, "Aberta"],
    ["paga", { status: "paid", paid_date: "2026-11-25", closing_date: "2026-11-16", due_date: "2026-11-23" }, "Paga"],
    ["sem compras", { status: "open", items_count: 0, total_amount: "0.00", closing_date: "2026-12-20", due_date: "2027-01-05" }, "Sem compras"],
  ])("etiqueta curta: %s", (_n, raw, label) => {
    const c = strip({ card: loja, focus: focusOf(raw), open: null });
    expect(pillOf(c).textContent).toBe(label);
  });

  it("a meta 'compra hoje → fatura de …' não quebra linha e usa reticências; o nome também", () => {
    const c = strip({ card: travel, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }), open: null });
    const meta = screen.getByText(/^compra hoje → fatura de /);
    expect(meta.style.whiteSpace).toBe("nowrap");
    expect(meta.style.overflow).toBe("hidden");
    expect(meta.style.textOverflow).toBe("ellipsis");
    const name = c.querySelector("b");
    expect(name.style.whiteSpace).toBe("nowrap");
    expect(name.style.textOverflow).toBe("ellipsis");
  });

  it("BUG-13: nome curto (até 8 letras) não encolhe; nome longo cede com reticências depois do final; o selo fica", () => {
    const c = strip({ card: { ...loja, used_limit: { amount: "1200.00", currency: "BRL" } }, focus: focusOf({ status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-16", due_date: "2026-11-23" }), open: null });
    const name = c.querySelector("b");
    expect(name.textContent).toBe("Loja");
    expect(name.style.flex).toBe("0 0 auto"); // não encolhe: nome curto aparece inteiro
    const last = name.nextElementSibling; // o final cede antes do nome (faixa estreita), com reticências; o selo não encolhe
    expect(last.textContent).toBe("••7710");
    expect(last.style.flex).toBe("0 1000 auto");
    expect(last.style.textOverflow).toBe("ellipsis");
    const long = strip({ card: { ...loja, description: "Cartão da empresa" }, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }), open: null });
    expect(long.querySelector("b").textContent).toBe("Cartão da empresa");
    expect(long.querySelector("b").style.flex).toBe("0 1 auto"); // cede depois do final (o final encolhe 1000 vezes mais depressa)
    expect(long.querySelector("b").style.minWidth).toBe("0px"); // cede com reticências só depois do final no piso
    const longLast = long.querySelector("b").nextElementSibling; // nome longo: o final guarda "••" + 2 dígitos, cortado limpo
    expect(longLast.textContent).toBe("••7710");
    expect(longLast.style.minWidth).toBe("1.9em");
    expect(longLast.style.textOverflow).toBe("clip");
    expect(c.textContent).toContain("Conferir");
  });

  it("o valor da faixa nunca é cortado: não encolhe e não quebra", () => {
    const c = strip({ card: principal, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05", total_amount: "1638.25" }), open: null });
    const amount = pillOf(c).nextElementSibling;
    expect(amount.textContent).toBe("R$ 1.638,25");
    expect(amount.parentElement.style.flex).toBe("0 0 auto"); // flex: none
    expect(amount.style.whiteSpace).toBe("nowrap");
  });
});
