// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatusPill } from "../StatusPill.jsx";

afterEach(cleanup);

const colors = (status, extra = {}) => {
  render(<StatusPill status={status} label="x" {...extra} />);
  const el = screen.getByText("x");
  return [el.style.backgroundColor, el.style.color];
};

describe("StatusPill (cores por situação, TI.42 / LF.04–07)", () => {
  it.each([
    ["overdue", "rgb(254, 242, 242)", "rgb(185, 28, 28)"],
    ["open", "rgb(239, 246, 255)", "rgb(29, 78, 216)"],
    ["closed", "rgb(255, 251, 235)", "rgb(146, 64, 14)"],
    ["paid", "rgb(236, 253, 245)", "rgb(4, 120, 87)"],
    ["empty", "rgb(243, 244, 246)", "rgb(55, 65, 81)"],
  ])("%s", (status, bg, fg) => expect(colors(status)).toEqual([bg, fg]));

  it.each([
    ["overdue", "rgb(255, 255, 255)", "rgb(185, 28, 28)"],
    ["closed", "rgb(255, 255, 255)", "rgb(146, 64, 14)"],
    ["paid", "rgb(255, 255, 255)", "rgb(4, 120, 87)"],
    ["open", "rgba(255, 255, 255, 0.22)", "rgb(255, 255, 255)"],
    ["empty", "rgba(255, 255, 255, 0.22)", "rgb(255, 255, 255)"],
  ])("sobre a arte do cartão (TI.27): %s", (status, bg, fg) => expect(colors(status, { onArt: true })).toEqual([bg, fg]));

  it("mostra o rótulo recebido pronto (N16), sem reescrever", () => {
    render(<StatusPill status="closed" label="Fechada · vence em 5 dias" />);
    expect(screen.getByText("Fechada · vence em 5 dias")).toBeInTheDocument();
  });

  it("12/700, pad 3 10, pílula, sem quebra de linha", () => {
    render(<StatusPill status="paid" label="Paga" />);
    const el = screen.getByText("Paga");
    expect([el.style.fontSize, el.style.fontWeight, el.style.padding, el.style.borderRadius, el.style.whiteSpace]).toEqual(["12px", "700", "3px 10px", "999px", "nowrap"]);
  });

  it("situação desconhecida cai no neutro (nunca some nem pinta de alarme)", () => {
    expect(colors("???")).toEqual(["rgb(243, 244, 246)", "rgb(55, 65, 81)"]);
  });
});

describe("StatusPill: sem rótulo não desenha", () => {
  it("sem label não desenha nada (nunca uma pílula vazia)", () => {
    for (const label of [undefined, null, ""]) {
      const { container, unmount } = render(<StatusPill status="paid" label={label} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
});
