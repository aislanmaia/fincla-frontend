// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { InvoiceStrip, stripTiles } from "../InvoiceStrip.jsx";

afterEach(cleanup);

const inv = (month, status, extra = {}) => ({ year: 2026, month, status, totalCents: 100000 + month, dueDate: `2026-${String(month + 1).padStart(2, "0")}-07`, closingDate: `2026-${String(month).padStart(2, "0")}-28`, paidDate: status === "paid" ? "2026-11-07" : null, isOverdue: false, ...extra });
const money = (a) => ({ amount: a, currency: "BRL" });
const forecast = (month) => ({ invoice: { year: 2026, month }, status: "forecast", installments_amount: money("100.00"), posted_amount: money("100.00"), projected_total: money("300.00") });
const { tiles, link } = stripTiles({ invoices: [inv(8, "paid"), inv(9, "paid"), inv(10, "paid"), inv(11, "open")], byInvoice: [forecast(12), forecast(1)], today: "2026-11-27" });

function mount(props = {}) {
  const onSelect = vi.fn();
  const onOpenCommitments = vi.fn();
  render(<InvoiceStrip tiles={tiles} link={link} selectedKey="2026-11" currency="BRL" onSelect={onSelect} onOpenCommitments={onOpenCommitments} {...props} />);
  return { onSelect, onOpenCommitments };
}

describe.each([["computador", false], ["celular", true]])("linha das faturas por teclado · %s", (_name, mobile) => {
  const tabs = () => screen.getAllByRole("tab");

  it("só o 'tab' escolhido entra na ordem do Tab (tabindex 0); os outros ficam em -1", () => {
    mount({ mobile });
    const marks = tabs().map((t) => [t.getAttribute("aria-selected"), t.tabIndex]);
    expect(marks.filter(([, i]) => i === 0)).toHaveLength(1);
    expect(marks.find(([sel]) => sel === "true")[1]).toBe(0);
    expect(marks.filter(([sel]) => sel !== "true").every(([, i]) => i === -1)).toBe(true);
  });

  it("seta para a direita e para a esquerda movem o foco para o vizinho; Home e End vão às pontas; dá a volta nas pontas", () => {
    mount({ mobile });
    const list = tabs();
    const at = list.findIndex((t) => t.getAttribute("aria-selected") === "true");
    list[at].focus();
    fireEvent.keyDown(list[at], { key: "ArrowRight" });
    expect(document.activeElement).toBe(list[(at + 1) % list.length]);
    fireEvent.keyDown(document.activeElement, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(list[at]);
    fireEvent.keyDown(document.activeElement, { key: "Home" });
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(document.activeElement, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(list.at(-1));
    fireEvent.keyDown(document.activeElement, { key: "ArrowRight" });
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(document.activeElement, { key: "End" });
    expect(document.activeElement).toBe(list.at(-1));
  });

  it("a seta só move o foco: quem escolhe a fatura é Enter/Espaço (o clique do botão), e o tabindex acompanha o foco", () => {
    const { onSelect } = mount({ mobile });
    const list = tabs();
    const at = list.findIndex((t) => t.getAttribute("aria-selected") === "true");
    list[at].focus();
    fireEvent.keyDown(list[at], { key: "ArrowLeft" });
    expect(onSelect).not.toHaveBeenCalled();
    const target = document.activeElement;
    expect(target).toBe(list[at - 1]);
    expect(target.tabIndex).toBe(0);
    fireEvent.click(target);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].key).toBe(tiles[at - 1].key);
  });

  it("outras teclas não mexem no foco", () => {
    mount({ mobile });
    const list = tabs();
    list[0].focus();
    fireEvent.keyDown(list[0], { key: "a" });
    expect(document.activeElement).toBe(list[0]);
  });
});

describe("computador: o link 'até {mmm/aa} →' não é um 'tab'", () => {
  it("fica FORA do tablist, e o tablist só tem tabs", () => {
    mount({ mobile: false });
    const link = screen.getByTestId("strip-link");
    const list = screen.getByRole("tablist", { name: "Faturas do cartão" });
    expect(list.contains(link)).toBe(false);
    expect(within(list).getAllByRole("tab").length).toBe(tiles.length);
    expect([...list.children].every((c) => c.getAttribute("role") === "tab")).toBe(true);
  });
  it("continua um botão que abre Compromissos, e as setas não o contam", () => {
    const { onOpenCommitments } = mount({ mobile: false });
    fireEvent.click(screen.getByTestId("strip-link"));
    expect(onOpenCommitments).toHaveBeenCalledTimes(1);
    const list = screen.getAllByRole("tab");
    list.at(-1).focus();
    fireEvent.keyDown(list.at(-1), { key: "ArrowRight" });
    expect(document.activeElement).toBe(list[0]);
  });
});
