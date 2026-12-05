// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecentItems, recentItems } from "../RecentItems.jsx";

const m = (v) => ({ amount: v.toFixed(2), currency: "BRL" });
const item = (id, date, description, amount, cat, extra = {}) => ({
  id, transaction_id: id, series_id: null, transaction_date: date, description, amount: m(amount).amount, installment_number: 1, total_installments: 1, modality: "cash",
  tags: { category: [{ id: `t${cat}`, name: cat, color: "#059669" }] }, purchase_info: { purchase_date: date }, ...extra,
});
const ITEMS = [
  item(903, "2026-11-17", "Drogasil", 82.97, "Saúde"),
  item(901, "2026-11-27", "iFood", 71.82, "Alimentação"),
  item(902, "2026-11-19", "Drogasil", 50.97, "Saúde"),
  item(900, "2026-11-01", "Padaria", 10, "Alimentação"),
];
const text = (el) => el.textContent.replace(/ /g, " ");

describe("recentItems (FA.51)", () => {
  it("os 3 mais recentes por data da compra, empate pelo id maior", () => {
    expect(recentItems(ITEMS).map((i) => i.id)).toEqual([901, 902, 903]);
    expect(recentItems([item(1, "2026-11-01", "a", 1, "x"), item(2, "2026-11-01", "b", 1, "x")]).map((i) => i.id)).toEqual([2, 1]);
  });
});

describe("RecentItems", () => {
  afterEach(cleanup);

  it("linha: data · descrição · pílula · valor (gasto com −)", () => {
    render(<RecentItems items={ITEMS} currency="BRL" onOpenItem={vi.fn()} onViewAll={vi.fn()} />);
    const rows = screen.getAllByTestId("recent-item");
    expect(rows).toHaveLength(3);
    expect(text(rows[0])).toBe("27 nov.iFoodAlimentação−R$ 71,82›");
    expect(text(rows[2])).toBe("17 nov.DrogasilSaúde−R$ 82,97›");
  });

  it("estorno entra com + (nunca recortado de texto formatado)", () => {
    render(<RecentItems items={[item(5, "2026-11-20", "Estorno: Loja", 30, "Compras", { modality: "refund" })]} currency="BRL" onOpenItem={vi.fn()} onViewAll={vi.fn()} />);
    expect(text(screen.getByTestId("recent-item"))).toContain("+R$ 30,00");
  });

  it("a linha abre a compra pelo id da transação; o link do título abre o Extrato sem item", () => {
    const onOpenItem = vi.fn();
    const onViewAll = vi.fn();
    render(<RecentItems items={ITEMS} currency="BRL" onOpenItem={onOpenItem} onViewAll={onViewAll} />);
    fireEvent.click(screen.getAllByTestId("recent-item")[1]);
    expect(onOpenItem).toHaveBeenCalledTimes(1);
    expect(onOpenItem.mock.calls[0][0].transactionIdRaw).toBe(902);
    fireEvent.click(screen.getByRole("button", { name: "Ver todos na aba Extrato" }));
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });

  it("sem lançamentos o bloco some", () => {
    const { container } = render(<RecentItems items={[]} currency="BRL" onOpenItem={vi.fn()} onViewAll={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    void within;
  });
});
