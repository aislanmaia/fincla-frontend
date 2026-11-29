// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearMorphMemory, useSectionHeight } from "../useSectionHeight.jsx";
import { readHeight, widthBucket, writeHeight } from "../dashboardShape.js";

/** jsdom não faz layout: a altura "medida" vem do atributo data-h do próprio elemento. */
beforeEach(() => {
  clearMorphMemory();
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

function Box({ skeleton, h, hidden = false, name = "box", morph = true }) {
  const { sentinel, minHeight } = useSectionHeight("o1", name, { skeleton, hidden, morph });
  return (
    <div data-testid="box" data-h={h} style={{ minHeight: skeleton ? minHeight : undefined }}>
      {sentinel}
    </div>
  );
}

describe("useSectionHeight: do tamanho do esqueleto ao tamanho real, sem salto", () => {
  it("anima a altura do contêiner de 293 px (esqueleto) a 350 px (real) em 286 ms (200 ms + 1,5 ms por px) e solta o estilo no fim", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    const box = getByTestId("box");
    // 57 px de diferença: a duração acompanha a diferença (≈ 1,5 ms por px) para nenhum quadro andar mais que 8 px
    expect(box.style.transition).toContain("height 286ms");
    expect(box.style.transition).toContain("cubic-bezier(.4,0,.2,1)");
    expect(box.style.height).toBe("350px");
    expect(box.style.overflow).toBe("hidden");
    act(() => { vi.advanceTimersByTime(900); });
    expect(box.style.height).toBe("");
    expect(box.style.transition).toBe("");
    expect(box.style.overflow).toBe("");
  });

  it("diferença pequena: 240 ms; diferença grande: mais devagar, no máximo 480 ms", () => {
    const run = (from, to) => {
      cleanup();
      clearMorphMemory();
      const r = render(<Box skeleton h={from} />);
      r.rerender(<Box skeleton={false} h={to} />);
      return r.getByTestId("box").style.transition;
    };
    expect(run(300, 320)).toContain("height 240ms");
    expect(run(300, 370)).toContain("height 305ms");
    expect(run(100, 900)).toContain("height 480ms");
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

  it("esqueleto que nunca chegou a aparecer (fase 'blank'): nada se vê, então nada desliza", () => {
    const { rerender, getByTestId } = render(<Box skeleton hidden h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    expect(getByTestId("box").style.height).toBe("");
  });

  it("morph desligado (bloco dentro de outro que já desliza): só guarda a altura, sem estilo de altura", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={293} morph={false} />);
    rerender(<Box skeleton={false} h={350} morph={false} />);
    expect(getByTestId("box").style.height).toBe("");
    expect(readHeight("o1", `box:${widthBucket()}`)).toBe(350);
  });

  it("esqueleto oculto, mas com OUTRA seção já visível: o que está embaixo seria empurrado, então desliza", () => {
    render(<Box skeleton={false} h={200} name="above" />); // outra seção já mostra conteúdo
    const b = render(<Box skeleton hidden h={293} name="below" />);
    b.rerender(<Box skeleton={false} h={350} name="below" />);
    const boxes = document.querySelectorAll("[data-testid=box]");
    expect(boxes[1].style.transition).toContain("height 286ms");
  });

  it("dois deslizes ao mesmo tempo somam: o segundo é mais lento para o que está abaixo não andar o dobro", () => {
    const a = render(<Box skeleton h={300} />);
    a.rerender(<Box skeleton={false} h={374} />); // 74 px: 822 ms
    const b = render(<Box skeleton h={293} />);
    b.rerender(<Box skeleton={false} h={350} />); // 57 px + 74 em curso: 1191 ms
    const boxes = document.querySelectorAll("[data-testid=box]");
    expect(boxes[0].style.transition).toContain("height 311ms");
    expect(boxes[1].style.transition).toContain("height 397ms");
  });

  it("esqueleto já com a medida certa: nada a animar", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={350} />);
    rerender(<Box skeleton={false} h={350} />);
    expect(getByTestId("box").style.height).toBe("");
  });

  it("guarda a altura final medida, por largura, e o esqueleto seguinte usa essa altura como mínimo", () => {
    const { rerender, getByTestId, unmount } = render(<Box skeleton h={293} />);
    rerender(<Box skeleton={false} h={350} />);
    act(() => { vi.advanceTimersByTime(900); });
    expect(readHeight("o1", `box:${widthBucket()}`)).toBe(350);
    unmount();
    render(<Box skeleton h={100} />);
    expect(getByTestId("box").style.minHeight).toBe("350px");
  });
});

describe("o esqueleto nunca grava a própria altura", () => {
  it("montou em esqueleto (h=293) e saiu antes do dado: a altura final guardada antes continua valendo", () => {
    writeHeight("o1", `box:${widthBucket()}`, 350);
    const { unmount } = render(<Box skeleton h={293} />);
    unmount();
    expect(readHeight("o1", `box:${widthBucket()}`)).toBe(350);
  });
  it("sem nada guardado, esqueleto desmontado não deixa nada guardado", () => {
    const { unmount } = render(<Box skeleton h={293} />);
    unmount();
    expect(readHeight("o1", `box:${widthBucket()}`)).toBe(0);
  });
});

describe("alturas guardadas por largura", () => {
  it("guarda só as últimas 5 larguras por organização", () => {
    for (const w of [300, 310, 320, 330, 340, 350]) writeHeight("o9", `box:${w}`, w);
    expect(readHeight("o9", "box:300")).toBe(0); // a mais antiga saiu
    expect(readHeight("o9", "box:350")).toBe(350);
    expect(readHeight("o9", "box:310")).toBe(310);
  });
  it("a leitura é feita uma vez por organização (sem JSON.parse a cada chamada)", () => {
    writeHeight("o8", "box:100", 100);
    const spy = vi.spyOn(JSON, "parse");
    for (let i = 0; i < 20; i += 1) readHeight("o8", "box:100");
    expect(spy.mock.calls.filter(([t]) => typeof t === "string" && t.includes("box:100")).length).toBeLessThanOrEqual(1);
  });
});

describe("timers do deslize", () => {
  it("um deslize novo cancela o timer do anterior: o estilo do segundo não é limpo pelo primeiro", () => {
    const { rerender, getByTestId } = render(<Box skeleton h={300} />);
    rerender(<Box skeleton={false} h={400} />);
    rerender(<Box skeleton h={400} />);
    rerender(<Box skeleton={false} h={520} />);
    act(() => { vi.advanceTimersByTime(400); }); // passou o fim do 1º (390), não o do 2º (420)
    expect(getByTestId("box").style.height).toBe("520px");
  });
  it("inFlight é podado: deslizes já terminados não somam na conta do próximo", () => {
    const a = render(<Box skeleton h={300} name="a" />);
    a.rerender(<Box skeleton={false} h={374} name="a" />);
    act(() => { vi.advanceTimersByTime(2000); });
    cleanup();
    const b = render(<Box skeleton h={293} name="b" />);
    b.rerender(<Box skeleton={false} h={350} name="b" />);
    expect(b.getByTestId("box").style.transition).toContain("height 286ms");
  });
});

describe("largura da chave", () => {
  it("390 px e 430 px não dividem a mesma altura guardada", () => {
    const at = (w) => { Object.defineProperty(window, "innerWidth", { configurable: true, value: w }); return widthBucket(); };
    expect(at(390)).not.toBe(at(430));
  });

  it("a janela mudou de largura sem novo render: o observador guarda a altura na chave da largura de AGORA", () => {
    const real = window.ResizeObserver;
    let notify = () => {};
    window.ResizeObserver = class { constructor(cb) { notify = cb; } observe() {} disconnect() {} };
    const setWidth = (w) => { Object.defineProperty(window, "innerWidth", { configurable: true, value: w }); return widthBucket(); };
    try {
      const w1 = setWidth(1000);
      render(<Box skeleton={false} h={200} />);
      const w2 = setWidth(500);
      act(() => notify([]));
      expect(readHeight("o1", `box:${w2}`)).toBe(200);
      expect(readHeight("o1", `box:${w1}`)).not.toBe(200 + 1); // (a chave antiga não é a que recebe a medida nova)
    } finally {
      window.ResizeObserver = real;
    }
  });
});
