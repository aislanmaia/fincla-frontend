// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSectionHeight } from "../useSectionHeight.jsx";
import { readHeight, widthBucket } from "../dashboardShape.js";

/** jsdom não faz layout: a altura "medida" vem do atributo data-h do próprio elemento. */
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect() {
    const h = Number(this.dataset?.h || 0);
    return { height: h, width: 100, top: 0, left: 0, right: 100, bottom: h, x: 0, y: 0, toJSON() {} };
  });
  window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Box({ skeleton, h }) {
  const { sentinel, minHeight } = useSectionHeight("o1", "box", { skeleton });
  return (
    <div data-testid="box" data-h={h} style={{ minHeight: skeleton ? minHeight : undefined }}>
      {sentinel}
    </div>
  );
}

describe("useSectionHeight: do tamanho do esqueleto ao tamanho real, sem salto", () => {
  it("anima a altura do contêiner de 293 px (esqueleto) a 350 px (real) em 271 ms (0,21 px/ms) e solta o estilo no fim", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    const box = getByTestId("box");
    // 57 px de diferença: a duração acompanha a diferença (≈ 0,21 px/ms) para nenhum quadro andar mais que 8 px
    expect(box.style.transition).toContain("height 271ms");
    expect(box.style.transition).toContain("cubic-bezier(.32,.72,0,1)");
    expect(box.style.height).toBe("350px");
    expect(box.style.overflow).toBe("hidden");
    act(() => { vi.advanceTimersByTime(400); });
    expect(box.style.height).toBe("");
    expect(box.style.transition).toBe("");
    expect(box.style.overflow).toBe("");
  });

  it("diferença pequena: 240 ms; diferença grande: mais devagar, no máximo 600 ms", () => {
    const run = (from, to) => {
      cleanup();
      const r = render(<Box skeleton h={from} />);
      r.rerender(<Box skeleton={false} h={to} />);
      return r.getByTestId("box").style.transition;
    };
    expect(run(300, 320)).toContain("height 240ms");
    expect(run(300, 400)).toContain("height 476ms");
    expect(run(100, 900)).toContain("height 600ms");
  });

  it("começa do tamanho do esqueleto: a altura inicial escrita é a do esqueleto", () => {
    const writes = [];
    const orig = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, "height");
    Object.defineProperty(CSSStyleDeclaration.prototype, "height", {
      configurable: true,
      get: orig.get,
      set(v) { writes.push(v); orig.set.call(this, v); },
    });
    try {
      const { rerender } = render(<Box skeleton h={293} />);
      rerender(<Box skeleton={false} h={350} />);
      expect(writes.slice(0, 2)).toEqual(["293px", "350px"]);
    } finally {
      Object.defineProperty(CSSStyleDeclaration.prototype, "height", orig);
    }
  });

  it("com reduced-motion não anima: nenhum estilo de altura", () => {
    window.matchMedia = (q) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
    const { rerender, getByTestId } = render(<Box skeleton h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    expect(getByTestId("box").style.height).toBe("");
    expect(getByTestId("box").style.transition).toBe("");
  });

  it("esqueleto já com a medida certa: nada a animar", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={350} />);
    rerender(<Box skeleton={false} h={350} />);
    expect(getByTestId("box").style.height).toBe("");
  });

  it("guarda a altura final medida, por largura, e o esqueleto seguinte usa essa altura como mínimo", () => {
    const { rerender, getByTestId, unmount } = render(<Box skeleton h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    act(() => { vi.advanceTimersByTime(400); });
    expect(readHeight("o1", `box:${widthBucket()}`)).toBe(350);
    unmount();
    render(<Box skeleton h={100} />);
    expect(getByTestId("box").style.minHeight).toBe("350px");
  });
});

describe("largura da chave", () => {
  it("390 px e 430 px não dividem a mesma altura guardada", () => {
    const at = (w) => { Object.defineProperty(window, "innerWidth", { configurable: true, value: w }); return widthBucket(); };
    expect(at(390)).not.toBe(at(430));
  });
});
