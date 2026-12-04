// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { AttentionCard, ATTENTION_TITLE } from "../AttentionCard.jsx";

afterEach(cleanup);

const alert = (n) => ({ id: `a${n}`, level: "attention", kind: "no-limit", cardId: n, cardName: `Cartão ${n}`, text: "sem limite informado", actions: [] });
const alerts = [1, 2, 3, 4].map(alert);
const mount = (props = {}) => render(<AttentionCard status="ready" alerts={alerts} isMobile onOpen={() => {}} {...props} />);
const underlined = (root) => [...root.querySelectorAll("*")].filter((el) => el.style.textDecoration.includes("underline"));

describe("'O que precisa da sua atenção': linha clicável nunca com cara de link web (regra do Owner 04/12)", () => {
  it("nem em repouso, nem com o mouse em cima, nem com o toque emulado (mouseenter): sem sublinhado", () => {
    const { container } = mount();
    const button = screen.getByRole("button", { name: new RegExp(ATTENTION_TITLE) });
    expect(underlined(container)).toEqual([]);
    fireEvent.pointerEnter(button, { pointerType: "mouse" });
    fireEvent.mouseEnter(button);
    expect(underlined(container)).toEqual([]);
    expect(screen.getByText("Ver todos (4)").style.textDecoration).toBe("none");
  });

  it("mouse em cima: fundo leve; toque (pointerType touch): fundo não fica preso; pressionado: .82", () => {
    mount();
    const button = screen.getByRole("button", { name: new RegExp(ATTENTION_TITLE) });
    expect(button.style.background).toBe("transparent");
    fireEvent.pointerEnter(button, { pointerType: "touch" });
    expect(button.style.background).toBe("transparent");
    fireEvent.pointerEnter(button, { pointerType: "mouse" });
    expect(button.style.background).not.toBe("transparent");
    fireEvent.pointerLeave(button);
    expect(button.style.background).toBe("transparent");
    fireEvent.pointerDown(button);
    expect(button.style.opacity).toBe("0.82");
    fireEvent.pointerUp(button);
    expect(button.style.opacity).toBe("1");
  });

  it("'Ver todos (4)' continua azul", () => {
    mount();
    expect(screen.getByText("Ver todos (4)").style.color).toBeTruthy();
  });
});
