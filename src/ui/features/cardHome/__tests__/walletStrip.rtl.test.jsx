// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

  it("a meta 'compra hoje → fatura de …' aparece só no cartão da frente, sem reticências e sem corte (Owner 04/12)", () => {
    const entry = { card: travel, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }), open: null };
    const { container } = render(<div><WalletCardArt entry={entry} today={TODAY} front /></div>);
    const meta = screen.getByText(/^compra hoje → fatura de /);
    expect(meta.style.textOverflow).toBe("");
    expect(meta.style.overflow).toBe("");
    const name = container.querySelector("b");
    expect(name.style.whiteSpace).toBe("nowrap");
    expect(name.style.textOverflow).toBe("ellipsis");
  });

  it("nos cartões de trás da pilha a linha da meta não existe", () => {
    const entry = { card: travel, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }), open: null };
    render(<div><WalletCardArt entry={entry} today={TODAY} front={false} /></div>);
    expect(screen.queryByText(/compra hoje/)).toBeNull();
    expect(screen.queryByTestId("wallet-meta")).toBeNull();
  });

  describe("meta do cartão da frente: ao lado do nome se cabe inteira; senão na própria linha, nunca cortada", () => {
    let colWidth;
    beforeEach(() => { globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: colWidth } }]); } disconnect() {} }; });
    afterEach(() => { delete globalThis.ResizeObserver; });
    const place = (width) => {
      colWidth = width;
      const entry = { card: travel, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05" }), open: null };
      render(<div><WalletCardArt entry={entry} today={TODAY} front /></div>);
      return screen.getByTestId("wallet-meta");
    };
    it("coluna larga: 'beside', uma linha só", () => {
      const m = place(400);
      expect(m.dataset.place).toBe("beside");
      expect(m.style.whiteSpace).toBe("nowrap");
    });
    it("coluna estreita: 'below', na própria linha abaixo da faixa, com o texto inteiro", () => {
      const m = place(60);
      expect(m.dataset.place).toBe("below");
      expect(m.style.position).toBe("absolute");
      expect(m.textContent).toMatch(/^compra hoje → fatura de /);
      expect(m.style.textOverflow).toBe("");
    });
  });

  describe("BUG-13/16/17: nome, final e selo por regra", () => {
    let widthOfRow;
    beforeEach(() => {
      // jsdom has no ResizeObserver: a stub that reports the row width (the measure the component chooses the final by).
      globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: widthOfRow } }]); } disconnect() {} };
    });
    afterEach(() => { delete globalThis.ResizeObserver; });
    const OVER = { ...loja, used_limit: { amount: "1200.00", currency: "BRL" } };
    const row = (card, width) => {
      widthOfRow = width;
      const c = strip({ card, focus: focusOf({ status: "open", is_overdue: true, days_overdue: 10, closing_date: "2026-11-16", due_date: "2026-11-23" }), open: null });
      return { c, name: c.querySelector("b"), last: c.querySelector('[data-testid="wallet-last"]') };
    };

    it("sem largura medida não mede texto (nada de canvas no primeiro quadro) e mostra tudo inteiro", () => {
      delete globalThis.ResizeObserver;
      const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
      const { last } = row(OVER, 100);
      expect(last.textContent).toBe("••7710");
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it("nome e final inteiros quando há espaço; o selo fica", () => {
      const { c, name, last } = row(OVER, 400);
      expect(name.textContent).toBe("Loja");
      expect(last.textContent).toBe("••7710");
      expect(c.textContent).toContain("Conferir");
    });

    it("falta espaço: o final vira os ÚLTIMOS dígitos (••10, nunca ••77) e o nome é o único que encolhe", () => {
      const { c, name, last } = row({ ...OVER, description: "Bradesco" }, 150);
      expect(last.textContent).toBe("••10");
      expect(name.style.flex).toBe("0 1 auto");
      expect(name.style.minWidth).toBe("0px");
      expect(name.style.textOverflow).toBe("ellipsis");
      expect(last.style.flex).toBe("0 0 auto"); // o final nunca encolhe por flex
      expect(last.nextElementSibling.style.flex).toBe("0 0 auto"); // nem o selo
      expect(c.textContent).toContain("Conferir");
    });

    it("nem a forma curta cabe ao lado do selo: sem final, o selo continua", () => {
      const { c, last } = row(OVER, 100);
      expect(last).toBeNull();
      expect(c.textContent).toContain("Conferir");
    });

    it("nome curto que só cabe inteiro sem o final: fica inteiro e sem final (forma 3), o selo continua", () => {
      const { c, name, last } = row(OVER, 160);
      expect(name.textContent).toBe("Loja");
      expect(last).toBeNull();
      expect(c.textContent).toContain("Conferir");
    });

    it("sem selo, o final inteiro cabe mais cedo", () => {
      const { last } = row({ ...loja, description: "Bradesco" }, 150);
      expect(last.textContent).toBe("••7710");
    });
  });

  it("o valor da faixa nunca é cortado: não encolhe e não quebra", () => {
    const c = strip({ card: principal, focus: focusOf({ status: "open", closing_date: "2026-12-20", due_date: "2027-01-05", total_amount: "1638.25" }), open: null });
    const amount = pillOf(c).nextElementSibling;
    expect(amount.textContent).toBe("R$ 1.638,25");
    expect(amount.parentElement.style.flex).toBe("0 0 auto"); // flex: none
    expect(amount.style.whiteSpace).toBe("nowrap");
  });
});
