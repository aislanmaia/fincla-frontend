// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StepProgress } from "../StepProgress.jsx";
import { BAR_H, SPACE, T } from "../../tokens";

afterEach(cleanup);

const rgb = (hex) => {
  const h = hex.replace("#", "");
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};

describe("StepProgress (A2)", () => {
  it("um traço por passo: feitos (até o atual) em T.ink, por fazer em T.border", () => {
    render(<StepProgress total={5} current={2} />);
    const dashes = screen.getByRole("progressbar").querySelectorAll("[data-step]");
    expect(dashes).toHaveLength(5);
    expect([...dashes].map((d) => d.getAttribute("data-state"))).toEqual(["done", "done", "todo", "todo", "todo"]);
    expect(dashes[1].style.background).toBe(rgb(T.ink));
    expect(dashes[2].style.background).toBe(rgb(T.border));
  });

  it("traço de BAR_H.thin (4) e espaço SPACE[4]", () => {
    render(<StepProgress total={3} current={1} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.style.gap).toBe(`${SPACE[4]}px`);
    expect(bar.querySelector("[data-step]").style.height).toBe(`${BAR_H.thin}px`);
  });

  it("a11y: aria-label “Passo {n} de {total}” e valores do progresso", () => {
    render(<StepProgress total={5} current={3} />);
    const bar = screen.getByRole("progressbar", { name: "Passo 3 de 5" });
    expect(bar).toHaveAttribute("aria-valuemin", "1");
    expect(bar).toHaveAttribute("aria-valuemax", "5");
    expect(bar).toHaveAttribute("aria-valuenow", "3");
  });

  it("aria-label informado vence o padrão", () => {
    render(<StepProgress total={4} current={1} ariaLabel="Cadastro rápido, passo 1 de 4" />);
    expect(screen.getByRole("progressbar", { name: "Cadastro rápido, passo 1 de 4" })).toBeInTheDocument();
  });

  it("total inválido não desenha nada", () => {
    const { container } = render(<StepProgress total={0} current={0} />);
    expect(container.firstChild).toBeNull();
  });
});
