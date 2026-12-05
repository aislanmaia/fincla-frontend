// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderToStaticMarkup } from "react-dom/server";

import { UndoToast } from "../UndoToast.jsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const TOAST = { id: "tx-1", label: '"Mercado" marcada como paga', revert: true };

describe("<UndoToast>", () => {
  it("não renderiza nada sem torrada", () => {
    const { container } = render(<UndoToast toast={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("anuncia sem interromper — role status, aria-live polite", () => {
    render(<UndoToast toast={TOAST} />);
    const region = screen.getByRole("status");
    // A ação JÁ aconteceu; um `alert` interromperia o que a pessoa faz agora.
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent('"Mercado" marcada como paga');
  });

  it("Desfazer chama o consumidor", async () => {
    const onUndo = vi.fn();
    render(<UndoToast toast={TOAST} onUndo={onUndo} />);
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("o × fecha sem desfazer", async () => {
    const onUndo = vi.fn();
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} onUndo={onUndo} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("some sozinha depois do TTL", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} onDismiss={onDismiss} ttlMs={3000} />);
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("um `onDismiss` novo a cada render NÃO reinicia o relógio", () => {
    // A página recria o callback a cada render; se ele fosse dependência do
    // efeito, o timer reiniciaria para sempre e a torrada nunca sumiria.
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { rerender } = render(
      <UndoToast toast={TOAST} onDismiss={() => onDismiss()} ttlMs={3000} />,
    );
    act(() => vi.advanceTimersByTime(2000));
    rerender(<UndoToast toast={TOAST} onDismiss={() => onDismiss()} ttlMs={3000} />);
    act(() => vi.advanceTimersByTime(1000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("uma torrada NOVA reinicia a contagem", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { rerender } = render(
      <UndoToast toast={TOAST} onDismiss={onDismiss} ttlMs={3000} />,
    );
    act(() => vi.advanceTimersByTime(2500));
    rerender(
      <UndoToast
        toast={{ id: "tx-2", label: "outra", revert: false }}
        onDismiss={onDismiss}
        ttlMs={3000}
      />,
    );
    act(() => vi.advanceTimersByTime(2500));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(500));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("<UndoToast> — sem cronômetro (N38) e visual de Cartões", () => {
  it("sem ttlMs segue o padrão de hoje: some sozinha em 6 s", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(5999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("ttlMs={null}: não some por tempo (10 min com timers falsos) e o Desfazer segue ali", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} onDismiss={onDismiss} ttlMs={null} />);
    act(() => vi.advanceTimersByTime(10 * 60 * 1000));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it("ttlMs={null}: o × e o Desfazer continuam funcionando", async () => {
    const onUndo = vi.fn();
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} onUndo={onUndo} onDismiss={onDismiss} ttlMs={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await userEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect([onUndo.mock.calls.length, onDismiss.mock.calls.length]).toEqual([1, 1]);
  });

  it("trocar de ttlMs número para null cancela o timer pendente", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { rerender } = render(<UndoToast toast={TOAST} onDismiss={onDismiss} ttlMs={3000} />);
    rerender(<UndoToast toast={TOAST} onDismiss={onDismiss} ttlMs={null} />);
    act(() => vi.advanceTimersByTime(60000));
    expect(onDismiss).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('variant="cards": link "Desfazer" em T.blueBar 14/600, alvo 44, sem fundo; fundo T.ink, raio chip', () => {
    render(<UndoToast toast={TOAST} variant="cards" ttlMs={null} onUndo={() => {}} />);
    const undo = screen.getByRole("button", { name: "Desfazer" });
    const c = getComputedStyle(undo);
    expect([c.color, c.fontSize, c.fontWeight, c.minHeight, c.minWidth, c.backgroundColor]).toEqual(["rgb(96, 165, 250)", "14px", "600", "44px", "44px", "transparent"]);
    const box = getComputedStyle(screen.getByRole("status"));
    expect([box.backgroundColor, box.borderRadius, box.padding, box.gap]).toEqual(["rgb(15, 15, 13)", "12px", "12px 16px", "12px"]);
  });

  it("variant padrão: o botão Desfazer de hoje não muda", () => {
    render(<UndoToast toast={TOAST} />);
    const c = getComputedStyle(screen.getByRole("button", { name: "Desfazer" }));
    expect([c.fontSize, c.fontWeight, c.backgroundColor]).toEqual(["12px", "700", "rgba(255, 255, 255, 0.16)"]);
  });

  it("celular (variant cards): lados 16; computador: centro embaixo", () => {
    const { rerender } = render(<UndoToast toast={TOAST} variant="cards" isMobile />);
    const s = screen.getByRole("status").style;
    expect([s.left, s.right, s.transform]).toEqual(["16px", "16px", ""]);
    rerender(<UndoToast toast={TOAST} variant="cards" />);
    expect([screen.getByRole("status").style.left, screen.getByRole("status").style.transform]).toEqual(["50%", "translateX(-50%)"]);
  });

  it("celular: 12 acima da barra de baixo, calculado sozinho (59 + max(17, área segura) + 12; a barra é 1+6+52+max(14, área))", () => {
    const html = renderToStaticMarkup(<UndoToast toast={TOAST} variant="cards" isMobile />);
    expect(html).toContain("bottom:calc(59px + max(17px, env(safe-area-inset-bottom, 0px)) + 12px)");
    // sem o componente precisar medir nada: não há prop de altura
    expect(UndoToast.length).toBe(1);
  });

  it("variant cards: entrada e saída SEM animação (§2.L, §2.M); o padrão de Transações mantém a classe animada", () => {
    const { rerender } = render(<UndoToast toast={TOAST} variant="cards" />);
    const box = screen.getByRole("status");
    expect(box.className).not.toMatch(/toast/);
    expect(box.style.animation).toBe("none");
    rerender(<UndoToast toast={TOAST} />);
    expect(screen.getByRole("status").className).toBe("fincla-toast");
  });

  it("variant cards sem onUndo (aviso de erro, TO.01): não há botão Desfazer; com onUndo há", () => {
    const { rerender } = render(<UndoToast toast={{ id: "e", label: "Não foi possível salvar" }} variant="cards" />);
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Não foi possível salvar");
    rerender(<UndoToast toast={TOAST} variant="cards" onUndo={() => {}} />);
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
  });

  it("variant cards não tem o ×; Transações continua com ele", () => {
    const { rerender } = render(<UndoToast toast={TOAST} variant="cards" onUndo={() => {}} onDismiss={() => {}} />);
    expect(screen.queryByRole("button", { name: "Fechar aviso" })).toBeNull();
    rerender(<UndoToast toast={TOAST} onUndo={() => {}} onDismiss={() => {}} />);
    expect(screen.getByRole("button", { name: "Fechar aviso" })).toBeInTheDocument();
  });

  it("anel de foco no link Desfazer dos Cartões: 2px T.blue, offset 2, só pelo teclado", async () => {
    const original = Element.prototype.matches; // o jsdom só acerta :focus-visible na 1ª vez: fixamos a resposta do navegador
    Element.prototype.matches = function matches(selector) { return selector === ":focus-visible" ? true : original.call(this, selector); };
    const user = userEvent.setup();
    render(<UndoToast toast={TOAST} variant="cards" onUndo={() => {}} />);
    await user.tab();
    const undo = screen.getByRole("button", { name: "Desfazer" });
    expect(undo).toHaveFocus();
    expect([undo.style.outline, undo.style.outlineOffset]).toEqual(["2px solid #2563EB", "2px"]);
    undo.blur();
    expect(undo.style.outline).toBe("");
    Element.prototype.matches = function matches(selector) { return selector === ":focus-visible" ? false : original.call(this, selector); };
    undo.focus();
    expect(undo.style.outline).toBe("");
    Element.prototype.matches = original;
  });

  it.each([["cards"], ["default"]])("variant %s: animationend NÃO dispensa o aviso (só ação ou fechamento, N38)", (variant) => {
    const onDismiss = vi.fn();
    render(<UndoToast toast={TOAST} variant={variant} ttlMs={null} onUndo={() => {}} onDismiss={onDismiss} />);
    const box = screen.getByRole("status");
    fireEvent.animationEnd(box);
    fireEvent.animationEnd(screen.getByRole("button", { name: "Desfazer" }));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
