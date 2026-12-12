// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { InstallmentProgress } from "../InstallmentProgress.jsx";
import { BAR_H, T } from "../../../../tokens";

afterEach(cleanup);

const rgb = (hex) => {
  const h = hex.replace("#", "");
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};
const mode = (container) => container.querySelector("[data-installment-progress]").getAttribute("data-mode");

describe("InstallmentProgress (A2: quadradinhos → barra)", () => {
  it("computador: até 24 parcelas são quadradinhos (InstallmentTicks)", () => {
    const { container } = render(<InstallmentProgress paid={8} total={24} />);
    expect(mode(container)).toBe("ticks");
    expect(container.querySelectorAll("[data-tick]")).toHaveLength(24);
  });

  it("computador: acima de 24 vira barra com o texto “{pagas}/{total} · faltam {n}”", () => {
    const { container } = render(<InstallmentProgress paid={12} total={48} />);
    expect(mode(container)).toBe("bar");
    expect(container.querySelectorAll("[data-tick]")).toHaveLength(0);
    expect(screen.getByText("12/48 · faltam 36")).toBeInTheDocument();
  });

  it("celular: acima de 12 já é barra; 12 ainda é quadradinho", () => {
    const { container, rerender } = render(<InstallmentProgress paid={2} total={13} isMobile />);
    expect(mode(container)).toBe("bar");
    rerender(<InstallmentProgress paid={2} total={12} isMobile />);
    expect(mode(container)).toBe("ticks");
  });

  it("barra: BAR_H.invoice, pagas T.green na proporção, trilho T.grayLight", () => {
    const { container } = render(<InstallmentProgress paid={33} total={240} />);
    const track = container.querySelector("[data-bar-track]");
    const fill = container.querySelector("[data-bar-fill]");
    expect(track.style.height).toBe(`${BAR_H.invoice}px`);
    expect(track.style.background).toBe(rgb(T.grayLight));
    expect(fill.style.background).toBe(rgb(T.green));
    expect(fill.style.width).toBe("13.75%");
    expect(screen.getByText("33/240 · faltam 207")).toBeInTheDocument();
  });

  it("'remaining' do BE vence a conta total − pagas (parcelas com buraco)", () => {
    render(<InstallmentProgress paid={10} total={48} remaining={37} />);
    expect(screen.getByText("10/48 · faltam 37")).toBeInTheDocument();
  });

  it("R-G1: pagas desconhecidas não viram zero: “—/{total}”, barra sem preenchimento", () => {
    const { container } = render(<InstallmentProgress paid={null} total={60} />);
    expect(screen.getByText("—/60")).toBeInTheDocument();
    expect(container.querySelector("[data-bar-fill]")).toBeNull();
  });

  it("a barra tem nome acessível com pagas e restantes", () => {
    render(<InstallmentProgress paid={12} total={48} />);
    expect(screen.getByRole("img", { name: "12 de 48 parcelas pagas, faltam 36" })).toBeInTheDocument();
  });

  it("showCaption={false} esconde o texto (quem chama escreve a linha dele, D9)", () => {
    render(<InstallmentProgress paid={12} total={48} showCaption={false} />);
    expect(screen.queryByText("12/48 · faltam 36")).toBeNull();
  });

  it("total inválido não desenha nada", () => {
    const { container } = render(<InstallmentProgress paid={0} total={null} />);
    expect(container.firstChild).toBeNull();
  });
});
