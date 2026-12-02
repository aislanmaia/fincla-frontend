// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CategoryPill } from "../CategoryPill.jsx";
import { colorTone } from "../../tokens";

afterEach(cleanup);

const pill = (props) => {
  render(<CategoryPill name="Lazer" color="#7C3AED" {...props} />);
  return screen.getByText(props?.name ?? "Lazer");
};

describe("CategoryPill", () => {
  it("texto no tom escuro e fundo no tom claro da cor da categoria (T78)", () => {
    const el = pill();
    expect(el.style.color.toLowerCase()).toBe(hexToRgb(colorTone("#7C3AED", "strong")));
    expect(el.style.backgroundColor.toLowerCase()).toBe(hexToRgb(colorTone("#7C3AED", "tint")));
  });

  it("cor nula parte de T.categoryNeutral; nunca cor por posição", () => {
    const el = pill({ color: null });
    expect(el.style.backgroundColor.toLowerCase()).toBe(hexToRgb(colorTone("#6B7280", "tint")));
  });

  it("11/600, pad 2 8, pílula", () => {
    const el = pill();
    expect([el.style.fontSize, el.style.fontWeight, el.style.padding, el.style.borderRadius]).toEqual(["11px", "600", "2px 8px", "999px"]);
  });

  it("corta em 160 (ou na coluna, se menor) com reticências e title com o nome inteiro", () => {
    const name = "Educação e cursos profissionais";
    const el = pill({ name });
    expect(el.style.maxWidth).toBe("min(160px, 100%)");
    expect([el.style.overflow, el.style.textOverflow, el.style.whiteSpace]).toEqual(["hidden", "ellipsis", "nowrap"]);
    expect(el).toHaveAttribute("title", name);
  });

  it("maxWidth da prop vale (ex.: coluna de 100)", () => {
    expect(pill({ maxWidth: 100 }).style.maxWidth).toBe("min(100px, 100%)");
  });

  it("o texto do tom escuro passa de 4,5:1 sobre o fundo claro para as cores da paleta", () => {
    for (const c of ["#7C3AED", "#F59E0B", "#3B82F6", "#059669", "#DC2626", "#14B8A6", "#EC4899", "#FACC15"]) {
      expect(contrast(colorTone(c, "strong"), colorTone(c, "tint")), c).toBeGreaterThanOrEqual(4.5);
    }
  });
});

function hexToRgb(h) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
function contrast(a, b) { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); }
