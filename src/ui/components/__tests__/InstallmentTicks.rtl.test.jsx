// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { InstallmentTicks } from "../InstallmentTicks.jsx";

afterEach(cleanup);

const ticks = (container) => [...container.querySelectorAll("[data-tick]")];
const states = (container) => ticks(container).map((t) => `${t.dataset.tick}:${t.dataset.state}`);

describe("InstallmentTicks", () => {
  it("3/10 com 2 pagas: 1–2 pagas, 3 atual, 4–10 próximas", () => {
    const { container } = render(<InstallmentTicks total={10} paid={2} current={3} />);
    expect(states(container)).toEqual(["1:paid", "2:paid", "3:current", "4:future", "5:future", "6:future", "7:future", "8:future", "9:future", "10:future"]);
  });

  it("cores: paga greenLight/greenDeep, atual ink/surface 10/700, próxima grayLight/inkMid 10/400", () => {
    const { container } = render(<InstallmentTicks total={4} paid={1} current={2} />);
    const [paid, cur, fut] = ticks(container);
    expect([paid.style.backgroundColor, paid.style.color]).toEqual(["rgb(236, 253, 245)", "rgb(4, 120, 87)"]);
    expect([cur.style.backgroundColor, cur.style.color, cur.style.fontWeight, cur.style.fontSize]).toEqual(["rgb(15, 15, 13)", "rgb(255, 255, 255)", "700", "10px"]);
    expect([fut.style.backgroundColor, fut.style.color, fut.style.fontWeight]).toEqual(["rgb(243, 244, 246)", "rgb(55, 65, 81)", "400"]);
  });

  it("grade de N colunas, gap 4, altura 22, raio 4", () => {
    const { container } = render(<InstallmentTicks total={10} paid={2} current={3} />);
    const grid = container.querySelector("[data-ticks]");
    expect([grid.style.gridTemplateColumns, grid.style.gap]).toEqual(["repeat(10, 1fr)", "4px"]);
    expect([ticks(container)[0].style.height, ticks(container)[0].style.borderRadius]).toEqual(["22px", "4px"]);
  });

  it("showNumbers mostra 1…N; sem ele os quadrados ficam sem número", () => {
    const { container, rerender } = render(<InstallmentTicks total={3} paid={0} current={1} showNumbers />);
    expect(ticks(container).map((t) => t.textContent)).toEqual(["1", "2", "3"]);
    rerender(<InstallmentTicks total={3} paid={0} current={1} showNumbers={false} />);
    expect(ticks(container).map((t) => t.textContent)).toEqual(["", "", ""]);
  });

  it("pagas null (não sabemos): nenhuma vira paga; só a atual e as neutras", () => {
    const { container } = render(<InstallmentTicks total={4} paid={null} current={2} />);
    expect(states(container)).toEqual(["1:future", "2:current", "3:future", "4:future"]);
  });

  it("a atual vence a paga se os números se cruzarem (pagas ≥ atual)", () => {
    const { container } = render(<InstallmentTicks total={4} paid={3} current={2} />);
    expect(states(container)).toEqual(["1:paid", "2:current", "3:paid", "4:future"]);
  });

  it("nome acessível diz parcela atual e pagas; sem pagas, só a atual", () => {
    const { rerender } = render(<InstallmentTicks total={10} paid={2} current={3} />);
    expect(screen.getByRole("img", { name: "Parcela 3 de 10, 2 pagas" })).toBeInTheDocument();
    rerender(<InstallmentTicks total={10} paid={null} current={3} />);
    expect(screen.getByRole("img", { name: "Parcela 3 de 10" })).toBeInTheDocument();
  });

  it("total inválido (0, negativo, null) não desenha nada", () => {
    for (const total of [0, -1, null, undefined]) {
      const { container, unmount } = render(<InstallmentTicks total={total} paid={0} current={1} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});

describe("InstallmentTicks: paidNumbers", () => {
  it("paidNumbers marca exatamente essas (aceita buracos) e a atual vence", () => {
    const { container } = render(<InstallmentTicks total={6} paidNumbers={[1, 3, 4]} current={4} />);
    expect(states(container)).toEqual(["1:paid", "2:future", "3:paid", "4:current", "5:future", "6:future"]);
  });
  it("paidNumbers vence `paid` e ignora números fora de 1..total", () => {
    const { container } = render(<InstallmentTicks total={3} paid={3} paidNumbers={[2, 9, 0]} current={null} />);
    expect(states(container)).toEqual(["1:future", "2:paid", "3:future"]);
  });
  it("nome acessível: sem current mantém as pagas; com current diz as duas coisas", () => {
    const { rerender } = render(<InstallmentTicks total={10} paidNumbers={[1, 2]} />);
    expect(screen.getByRole("img", { name: "10 parcelas, 2 pagas" })).toBeInTheDocument();
    rerender(<InstallmentTicks total={10} paid={1} />);
    expect(screen.getByRole("img", { name: "10 parcelas, 1 paga" })).toBeInTheDocument();
    rerender(<InstallmentTicks total={10} paidNumbers={[1, 2]} current={5} />);
    expect(screen.getByRole("img", { name: "Parcela 5 de 10, 2 pagas" })).toBeInTheDocument();
    rerender(<InstallmentTicks total={10} />);
    expect(screen.getByRole("img", { name: "10 parcelas" })).toBeInTheDocument();
  });
});
