// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CardShowcase, mobileLegend, mobileShowcaseOrder } from "../CardShowcase.jsx";
import { loja, principal, travel } from "./homeMass.js";

const entryOf = (card) => ({ card, focus: null, open: null });
const three = [entryOf(principal), entryOf(loja), entryOf(travel)];
const twenty = Array.from({ length: 20 }, (_, i) => entryOf({ ...principal, id: 100 + i, public_id: `c${i}`, description: `Cartão ${i + 1}`, last4: String(1000 + i) }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const mount = (props = {}) => {
  const onClose = vi.fn(); const onChoose = vi.fn();
  render(<CardShowcase isMobile entries={three} frontId={loja.id} today="2026-11-27" onClose={onClose} onChoose={onChoose} {...props} />);
  return { onClose, onChoose };
};
const cards = () => [...document.querySelectorAll("[data-showcase-card]")];

describe("vitrine no celular (opção A)", () => {
  it("regras puras: legenda é a situação depois do ·; o da frente vai primeiro e o resto segue a ordem da carteira", () => {
    expect(mobileLegend("Aberta · fecha em 3 dias")).toBe("fecha em 3 dias");
    expect(mobileLegend("Vencida")).toBe("vencida");
    expect(mobileLegend(null)).toBe("");
    expect(mobileShowcaseOrder(three, travel.id).map((e) => e.card.id)).toEqual([travel.id, principal.id, loja.id]);
    expect(mobileShowcaseOrder(three, 999)).toBe(three);
  });

  it("ordem, contorno e 'Na frente agora' só no cartão da frente", () => {
    mount();
    expect(cards().map((b) => Number(b.dataset.showcaseCard))).toEqual([loja.id, principal.id, travel.id]);
    const flags = cards().map((b) => b.dataset.front);
    expect(flags).toEqual(["true", "false", "false"]);
    expect(cards()[0].textContent).toContain("Na frente agora");
    expect(cards()[1].textContent).not.toContain("Na frente agora");
    expect(within(cards()[0]).getByTestId("showcase-art").style.boxShadow).toContain("3px");
    expect(within(cards()[1]).getByTestId("showcase-art").style.boxShadow).not.toContain("3px");
    expect(screen.getByText("Seus 3 cartões")).toBeTruthy();
    expect(screen.getByText("Toque num cartão para pôr na frente")).toBeTruthy();
  });

  it("escolher traz para a frente e fecha; Fechar, o véu e o Esc fecham", () => {
    const a = mount();
    fireEvent.click(cards()[1]);
    act(() => { vi.advanceTimersByTime(300); });
    expect(a.onChoose).toHaveBeenCalledWith(principal.id);
    expect(a.onClose).toHaveBeenCalled();
    cleanup();
    const b = mount();
    fireEvent.click(screen.getByRole("button", { name: /Fechar/ }));
    act(() => { vi.advanceTimersByTime(300); });
    expect(b.onClose).toHaveBeenCalledTimes(1);
    cleanup();
    const c = mount();
    fireEvent.click(document.querySelector("[data-testid=card-showcase] > div[aria-hidden]"));
    act(() => { vi.advanceTimersByTime(300); });
    expect(c.onClose).toHaveBeenCalledTimes(1);
    cleanup();
    const d = mount();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    act(() => { vi.advanceTimersByTime(300); });
    expect(d.onClose).toHaveBeenCalledTimes(1);
  });

  it("20 cartões: todos na mesma coluna rolável, sem paginação nem pontos", () => {
    mount({ entries: twenty, frontId: twenty[0].card.id });
    expect(cards()).toHaveLength(20);
    expect(screen.getByText("Seus 20 cartões")).toBeTruthy();
    expect(within(screen.getByTestId("showcase-scroll")).getAllByRole("button")).toHaveLength(20);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByLabelText(/Página/i)).toBeNull();
  });

  it("guarda do toque de abertura: o clique da soltura não escolhe nem fecha; depois de soltar e 350 ms, vale", () => {
    const { onClose, onChoose } = mount({ guardRelease: true });
    fireEvent.click(cards()[1]);
    fireEvent.click(document.querySelector("[data-testid=card-showcase] > div[aria-hidden]"));
    expect(onChoose).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new Event("pointerup")); });
    act(() => { vi.advanceTimersByTime(400); });
    fireEvent.click(cards()[1]);
    act(() => { vi.advanceTimersByTime(300); });
    expect(onChoose).toHaveBeenCalledWith(principal.id);
  });

  it("a legenda faz parte do botão: tocar nela escolhe aquele cartão; o vão entre itens fecha sem trocar", () => {
    const { onClose, onChoose } = mount();
    const legend = cards()[1].querySelector("span:last-child");
    expect(legend.closest("button")).toBe(cards()[1]);
    fireEvent.click(legend);
    act(() => { vi.advanceTimersByTime(300); });
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(principal.id);
    cleanup();
    const again = mount();
    fireEvent.click(screen.getByTestId("showcase-scroll"));
    act(() => { vi.advanceTimersByTime(300); });
    expect(again.onChoose).not.toHaveBeenCalled();
    expect(again.onClose).toHaveBeenCalledTimes(1);
  });

  it("desce de cima ao abrir e sobe ao fechar; a escolha só vale depois que a vitrine sobe", () => {
    const { onClose, onChoose } = mount();
    const panel = () => screen.getByRole("dialog");
    expect(panel().style.transform).toBe("translateY(-100%)");
    act(() => { vi.advanceTimersByTime(30); });
    expect(panel().style.transform).toBe("translateY(0)");
    expect(panel().style.transition).toContain("320ms");
    fireEvent.click(cards()[1]);
    expect(panel().style.transform).toBe("translateY(-100%)");
    expect(onChoose).not.toHaveBeenCalled();
    fireEvent.click(cards()[2]);
    act(() => { vi.advanceTimersByTime(300); });
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(principal.id);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("vitrine em grade (computador): legenda dentro do botão", () => {
  it("tocar na legenda do 2º cartão o escolhe; clicar no vão da grade fecha sem trocar", () => {
    window.innerWidth = 1440; window.innerHeight = 900;
    const onClose = vi.fn(); const onChoose = vi.fn();
    render(<CardShowcase entries={three} today="2026-11-27" onClose={onClose} onChoose={onChoose} />);
    const second = cards()[1];
    expect(within(screen.getByTestId("showcase-grid")).getAllByRole("button")).toHaveLength(3);
    const caption = second.querySelector("span:last-child");
    expect(caption.closest("button")).toBe(second);
    fireEvent.click(caption);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(Number(second.dataset.showcaseCard));
    onChoose.mockClear(); onClose.mockClear();
    fireEvent.click(screen.getByTestId("showcase-grid"));
    expect(onChoose).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("vitrine em grade: véu e centralização", () => {
  it("o véu é opaco o bastante (.86 sobre o fundo) e a grade tem só as colunas que usa (3 cartões → 3 colunas, centralizadas)", () => {
    window.innerWidth = 1440; window.innerHeight = 900;
    render(<CardShowcase entries={three} today="2026-11-27" onClose={() => {}} onChoose={() => {}} />);
    expect(screen.getByTestId("showcase-veil").style.background).toContain("0.86");
    const cols = screen.getByTestId("showcase-grid").style.gridTemplateColumns;
    expect(cols).toMatch(/^repeat\(3,/);
    expect(screen.getByTestId("showcase-grid").style.justifyContent).toBe("center");
  });
});
