// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MOTION } from "../../../tokens";
import { CardShowcase } from "../CardShowcase.jsx";
import { WalletStack, arrange, swapWithFront } from "../WalletStack.jsx";
import { loja, principal, travel } from "./homeMass.js";

const entryOf = (card) => ({ card, focus: null, open: null });
const three = [entryOf(principal), entryOf(loja), entryOf(travel)];
const twenty = Array.from({ length: 20 }, (_, i) => entryOf({ ...principal, id: 100 + i, public_id: `c${i}`, description: `Cartão ${i + 1}`, last4: String(1000 + i) }));

const reduce = (on) => { window.matchMedia = (q) => ({ matches: on && q.includes("reduce"), addEventListener() {}, removeEventListener() {} }); };
const advance = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const slots = () => [...document.querySelectorAll("[data-wallet-card]")].map((el) => [Number(el.dataset.walletCard), Number(el.dataset.slot)]).sort((a, b) => a[0] - b[0]);
const frontCount = () => slots().filter(([, slot]) => slot === 0).length;

beforeEach(() => { vi.useFakeTimers(); reduce(false); });
afterEach(() => { cleanup(); vi.useRealTimers(); delete window.matchMedia; });

function Harness({ entries = three, onSettled, onPhase, onOpenShowcase }) {
  const [front, setFront] = React.useState(entries[0].card.id);
  return <WalletStack entries={entries} frontId={front} today="2026-11-27" onPick={setFront} onSettled={onSettled} onPhase={onPhase} onOpenShowcase={onOpenShowcase} />;
}
const click = (id) => fireEvent.click(document.querySelector(`[data-wallet-card="${id}"]`));

describe("carteira animada (TI.21–TI.22, §2.M)", () => {
  it("ordem: o escolhido vai para a frente e a frente atual ocupa a vaga dele; os outros não mexem", () => {
    expect(arrange([1, 2, 3], 3)).toEqual([3, 1, 2]);
    expect(swapWithFront([1, 2, 3], 3)).toEqual([3, 2, 1]);
    expect(swapWithFront([1, 2, 3], 1)).toEqual([1, 2, 3]);
  });

  it("tocar num cartão de trás: salta, troca em 140 ms e termina por TIMER (460 ms), sem animationend; sempre um só cartão na frente", () => {
    const onSettled = vi.fn(); const onPhase = vi.fn();
    render(<Harness onSettled={onSettled} onPhase={onPhase} />);
    expect(slots()).toEqual([[1, 0], [2, 1], [3, 2]]);
    click(2);
    expect(onPhase).toHaveBeenLastCalledWith("moving");
    for (let t = 0; t < MOTION.duration.d460; t += 20) { expect(frontCount()).toBe(1); advance(20); }
    expect(slots()).toEqual([[1, 1], [2, 0], [3, 2]]);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith(2);
    expect(onPhase).toHaveBeenLastCalledWith("idle");
  });

  it("a frente só troca depois de 140 ms (o salto vem antes)", () => {
    render(<Harness />);
    click(2);
    advance(MOTION.duration.d140 - 1);
    expect(slots().find(([id]) => id === 1)[1]).toBe(0);
    advance(1);
    expect(slots().find(([id]) => id === 2)[1]).toBe(0);
  });

  it("trocar no meio da animação: nunca dois na frente, só o último assenta e o primeiro nunca chega a 'assentar'", () => {
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} />);
    click(2);
    advance(60);
    click(3);
    for (let t = 0; t < 700; t += 10) { expect(frontCount()).toBe(1); advance(10); }
    expect(slots().find(([, s]) => s === 0)[0]).toBe(3);
    expect(onSettled.mock.calls).toEqual([[3]]);
  });

  it("reduzir movimento: só esmaece (120 ms), troca e reaparece, sem transform animado nem salto", () => {
    reduce(true);
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} />);
    click(3);
    const group = screen.getByRole("group", { name: /Carteira com 3 cartões/ });
    expect(group.style.opacity).toBe("0");
    expect(slots().find(([, s]) => s === 0)[0]).toBe(1);
    advance(MOTION.duration.d120);
    expect(slots().find(([, s]) => s === 0)[0]).toBe(3);
    expect(group.style.opacity).toBe("1");
    expect(onSettled).toHaveBeenCalledWith(3);
    for (const el of document.querySelectorAll("[data-wallet-card]")) expect(el.style.transition).toMatch(/none/);
  });

  it("só 3 cartões aparecem na pilha; os de trás ficam invisíveis, inertes e fora da ordem de Tab", () => {
    render(<Harness entries={twenty.slice(0, 5)} />);
    const hidden = [...document.querySelectorAll("[data-wallet-card]")].filter((el) => Number(el.dataset.slot) >= 3);
    expect(hidden.length).toBe(2);
    for (const el of hidden) { expect(el.getAttribute("aria-hidden")).toBe("true"); expect(el.style.pointerEvents).toBe("none"); expect(el.tabIndex).toBe(-1); expect(el.style.opacity).toBe("0"); }
  });

  it("segurar 450 ms ou arrastar mais de 36 px para baixo abre a vitrine; soltar antes não", () => {
    const onOpenShowcase = vi.fn();
    render(<Harness onOpenShowcase={onOpenShowcase} />);
    const group = screen.getByRole("group", { name: /Carteira/ });
    fireEvent.pointerDown(group, { clientY: 100 });
    advance(MOTION.holdMs - 10);
    fireEvent.pointerUp(group);
    advance(50);
    expect(onOpenShowcase).not.toHaveBeenCalled();
    fireEvent.pointerDown(group, { clientY: 100 });
    advance(MOTION.holdMs);
    expect(onOpenShowcase).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(group);
    fireEvent.pointerDown(group, { clientY: 100 });
    fireEvent.pointerMove(group, { clientY: 100 + MOTION.dragPx + 1 });
    expect(onOpenShowcase).toHaveBeenCalledTimes(2);
  });

  it("o conjunto de cartões mudou (outra organização): a pilha refaz a ordem na hora e some o que era do outro", () => {
    const { rerender } = render(<Harness entries={three} />);
    click(2);
    advance(50);
    rerender(<WalletStack entries={[entryOf({ ...principal, id: 7, description: "Outra org" })]} frontId={7} today="2026-11-27" />);
    expect(slots()).toEqual([[7, 0]]);
    expect(screen.queryByLabelText(/Loja/)).toBeNull();
  });
});

describe("vitrine 'Ver todos os cartões' (TI.72–TI.79, N41)", () => {
  const open = (width, height, entries = twenty) => {
    window.innerWidth = width; window.innerHeight = height;
    const onClose = vi.fn(); const onChoose = vi.fn();
    render(<div><button type="button">gatilho</button><CardShowcase entries={entries} today="2026-11-27" onClose={onClose} onChoose={onChoose} /></div>);
    return { onClose, onChoose, dialog: screen.getByRole("dialog") };
  };
  const cardsOnPage = () => within(screen.getByTestId("showcase-grid")).getAllByRole("button");

  it.each([[1440, 900, 12], [1920, 1080, 15], [2560, 1080, 18]])("a %i px: %i de altura → %i cartões por página, com 20 cartões", (w, h, per) => {
    open(w, h);
    expect(cardsOnPage().length).toBe(per);
    expect(screen.getByLabelText("Página 1 de 2").textContent).toBe("1 / 2");
    expect(screen.getByRole("button", { name: /^Próximos 8$|^Próximos \d+/ })).toBeTruthy();
  });

  it("termina a troca de página por TIMER, sem animationend, e a 2ª página traz o resto (20 − 12 = 8)", () => {
    const { dialog } = open(1440, 900);
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    advance(MOTION.duration.d140);
    advance(MOTION.duration.d220 + MOTION.stagger.small * 6);
    expect(cardsOnPage().length).toBe(8);
    expect(screen.getByLabelText("Página 2 de 2").textContent).toBe("2 / 2");
    expect(cardsOnPage()[0].parentElement.style.opacity).toBe("1");
  });

  it("rodar a roda duas vezes seguidas conta uma página só (trava de 550 ms)", () => {
    const { dialog } = open(1440, 900);
    fireEvent.wheel(dialog, { deltaY: 120 });
    fireEvent.wheel(dialog, { deltaY: 120 });
    advance(1000);
    expect(screen.getByLabelText(/Página \d de 2/).textContent).toBe("2 / 2");
  });

  it("reduzir movimento: troca de página na hora, sem animação de saída", () => {
    reduce(true);
    const { dialog } = open(1440, 900);
    fireEvent.keyDown(dialog, { key: "PageDown" });
    expect(cardsOnPage().length).toBe(8);
    expect(screen.getByLabelText("Página 2 de 2")).toBeTruthy();
  });

  it("Esc fecha e o foco fica preso: Tab no último volta ao primeiro", () => {
    const { dialog, onClose } = open(1440, 900);
    const focusables = [...dialog.querySelectorAll("button")];
    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("escolher um cartão devolve o id e fecha", () => {
    const { onChoose, onClose } = open(1440, 900);
    fireEvent.click(cardsOnPage()[3]);
    expect(onChoose).toHaveBeenCalledWith(103);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("toque que atravessa a vitrine (Owner 04/12: escolheu 'Principal' e ficou no 'Loja')", () => {
  const mountShowcase = (guardRelease) => {
    const onClose = vi.fn(); const onChoose = vi.fn();
    render(<CardShowcase entries={three} today="2026-11-27" guardRelease={guardRelease} onClose={onClose} onChoose={onChoose} />);
    return { onClose, onChoose };
  };
  const tile = (name) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

  it("aberta por segurar/arrastar (dedo ainda embaixo): o clique que sai ao soltar não escolhe nem fecha", () => {
    const { onClose, onChoose } = mountShowcase(true);
    fireEvent.click(tile("Loja")); // o clique sintético do soltar, sobre o cartão que ficou sob o dedo
    fireEvent.click(document.querySelector("[data-testid=card-showcase] > div[aria-hidden]"));
    expect(onChoose).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("depois de soltar o dedo (e a folga do clique sintético) a vitrine volta a escolher normalmente", () => {
    const { onClose, onChoose } = mountShowcase(true);
    fireEvent.pointerUp(document.body);
    fireEvent.click(tile("Principal")); // dentro da folga: ainda ignorado
    expect(onChoose).not.toHaveBeenCalled();
    advance(400);
    fireEvent.click(tile("Principal"));
    expect(onChoose).toHaveBeenCalledWith(principal.id);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("aberta por toque comum (menu, link): escolhe no primeiro toque, sem espera", () => {
    const { onChoose } = mountShowcase(false);
    fireEvent.click(tile("Travel"));
    expect(onChoose).toHaveBeenCalledWith(travel.id);
  });

  it("carteira: segurar 450 ms avisa que o dedo ainda está embaixo ({ held: true })", () => {
    const onOpenShowcase = vi.fn();
    render(<Harness onOpenShowcase={onOpenShowcase} />);
    fireEvent.pointerDown(screen.getByRole("group"), { clientY: 100 });
    advance(MOTION.holdMs + 10);
    expect(onOpenShowcase).toHaveBeenCalledWith({ held: true });
  });
});
