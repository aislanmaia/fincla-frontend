// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MovementTag } from "../MovementTag.jsx";
import { RADIUS, T } from "../../tokens";
import { TYPE } from "../../typography";

afterEach(cleanup);

const rgb = (hex) => {
  const h = hex.replace("#", "");
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};

describe("MovementTag (A2, TX14)", () => {
  it("mostra o rótulo", () => {
    render(<MovementTag label="Abatimento de dívida" />);
    expect(screen.getByText("Abatimento de dívida")).toBeInTheDocument();
  });

  it("fundo T.bg, borda 1 px tracejada T.borderHov, texto TYPE.captionStrong T.inkMid, raio de pílula", () => {
    render(<MovementTag label="Empréstimo recebido" />);
    const el = screen.getByText("Empréstimo recebido");
    expect(el.style.background).toBe(rgb(T.bg));
    expect(el.style.border).toBe(`1px dashed ${rgb(T.borderHov)}`);
    expect(el.style.color).toBe(rgb(T.inkMid));
    expect([el.style.fontSize, el.style.fontWeight]).toEqual([`${TYPE.captionStrong.fontSize}px`, String(TYPE.captionStrong.fontWeight)]);
    expect(el.style.borderRadius).toBe(`${RADIUS.pill}px`);
  });

  it("mesma caixa da etiqueta de categoria de Transações (1px 6px sem borda): 1 px de borda + 0 5px", () => {
    render(<MovementTag label="Abatimento de dívida" />);
    const el = screen.getByText("Abatimento de dívida");
    expect(el.style.padding).toBe("0px 5px");
    expect(el.style.whiteSpace).toBe("nowrap");
  });

  it("sem rótulo não desenha nada", () => {
    const { container } = render(<MovementTag label="" />);
    expect(container.firstChild).toBeNull();
  });
});
