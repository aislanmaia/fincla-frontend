/** @vitest-environment jsdom */
/* A faixa de Transações com Dívidas (B7: TX1–TX7, TX28–TX30, R-TX8, P21).
   Os limiares são os medidos na prancha aprovada `TransacoesFaixaComputador`; o que o conteúdo pede é estubado
   (jsdom não tem layout) com larguras escolhidas à mão e a conta escrita no teste. */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

import { STRIP_THRESHOLDS, TransactionsStats, stripLayoutMode } from "../TransactionsStats.jsx";
import { T } from "../../../tokens";
import { fmtValorDaLinha } from "../shared/transactionFormat.js";

const NB = " ";
let stripWidth = 0;
let borderPx = 0; // a diferença entre a largura da caixa (offsetWidth) e a interna (clientWidth)
let measure = { label: 0, labelMin: 0, value: 0 };

beforeEach(() => {
  stripWidth = 0;
  borderPx = 0;
  measure = { label: 0, labelMin: 0, value: 0 };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb) { this.cb = cb; }
      observe(el) { this.cb([{ target: el }]); }
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() { return this.hasAttribute("data-layout") || this.hasAttribute("data-spec") ? stripWidth - borderPx : 0; },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get() {
      const kind = this.getAttribute("data-measure");
      if (kind) {
        const v = measure[kind];
        if (!Array.isArray(v)) return v;
        const same = [...this.closest("[data-layout]").querySelectorAll(`[data-measure="${kind}"]`)];
        return v[same.indexOf(this)] ?? 0;
      }
      return this.hasAttribute("data-layout") ? stripWidth : 0;
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete HTMLElement.prototype.clientWidth;
  delete HTMLElement.prototype.offsetWidth;
});

const fmt = (v) => fmtValorDaLinha(v, "BRL");
const base = { receita: 0, despesa: 4603.23, resultado: -4603.23, countReceita: 0, countDespesa: 7, countEstorno: 0, totalEstorno: 0, fmt, currency: "BRL" };
const dez = { ...base, debtPaydown: 49403.17 };
const nov = { ...base, despesa: 350, resultado: -350, received: 20000 };
const both = { ...base, debtPaydown: 49403.17, received: 20000 };

const drawAt = (width, props) => {
  stripWidth = width;
  const utils = render(<TransactionsStats {...props} />);
  const box = utils.container.querySelector("[data-layout]");
  return { ...utils, layout: box?.getAttribute("data-layout"), spec: box?.getAttribute("data-spec") };
};
const text = (c) => c.textContent.replace(/[ \t\n]+/g, " ");

describe("goldens (TX2, TX28)", () => {
  it("dezembro: 4 números, na ordem Receitas · Despesas · Resultado · Abatimento de dívida", () => {
    const { container } = drawAt(1168, dez);
    const figs = [...container.querySelectorAll("[data-fig]")];
    expect(figs.map((f) => f.getAttribute("data-fig"))).toEqual(["receitas", "despesas", "resultado", "abatimento"]);
    const t = text(container);
    expect(t).toContain("Abatimento de dívida");
    expect(t).toContain(`−R$${NB}49.403,17`);
    expect(t).toContain(`−R$${NB}4.603,23`);
  });

  it("novembro: 4 números com Empréstimo recebido +R$ 20.000,00 (sem abatimento), Receitas 0,00 e Resultado −350,00", () => {
    const { container } = drawAt(1168, nov);
    const figs = [...container.querySelectorAll("[data-fig]")];
    expect(figs.map((f) => f.getAttribute("data-fig"))).toEqual(["receitas", "despesas", "resultado", "recebido"]);
    const t = text(container);
    expect(t).toContain("Empréstimo recebido");
    expect(t).toContain(`+R$${NB}20.000,00`);
    expect(t).toContain(`−R$${NB}350,00`);
    expect(container.querySelector('[data-spec="TX28"]')).not.toBeNull();
    expect(t).not.toContain("Abatimento");
  });

  it("os dois no mesmo mês: 5 números, Empréstimo recebido por último e em T.inkMid", () => {
    const { container } = drawAt(1168, both);
    const figs = [...container.querySelectorAll("[data-fig]")];
    expect(figs.map((f) => f.getAttribute("data-fig"))).toEqual(["receitas", "despesas", "resultado", "abatimento", "recebido"]);
    const valor = figs.at(-1).querySelector('[data-spec="TX2"]');
    const probe = document.createElement("span");
    probe.style.color = T.inkMid;
    expect(valor.style.color).toBe(probe.style.color);
    expect(figs[3].querySelector('[data-spec="TX2"]').style.color).toBe(probe.style.color);
  });

  it("rótulos nunca abreviam, mesmo na faixa mais estreita", () => {
    const { container } = drawAt(300, dez);
    expect(text(container)).toContain("Receitas");
    expect(text(container)).not.toMatch(/\bRec\b|\bDesp\b|\bResult\b/);
  });
});

describe("4 números: limiares medidos (TX3–TX5)", () => {
  it.each([
    [1168, "row-beside", "TX3"],
    [880, "row-beside", "TX3"],
    [879, "grid2-beside", "TX4"],
    [752, "grid2-beside", "TX4"],
    [520, "grid2-beside", "TX4"],
    [519, "grid2-top", "TX5"],
    [496, "grid2-top", "TX5"],
  ])("faixa de %i px → %s", (w, layout, spec) => {
    const r = drawAt(w, dez);
    expect(r.layout).toBe(layout);
    expect(r.spec).toBe(spec);
  });

  it("rótulo ao lado nos dois primeiros; em cima no último", () => {
    const beside = drawAt(880, dez);
    expect(beside.container.querySelector("[data-fig]").style.flexDirection).toBe("row");
    cleanup();
    const top = drawAt(519, dez);
    expect(top.container.querySelector("[data-fig]").style.flexDirection).toBe("column");
  });
});

describe("limiares pela largura da caixa, com a borda", () => {
  it("com a borda de 2 px, 880 de caixa já é a linha e 879 ainda não (clientWidth seria 878 e 877)", () => {
    borderPx = 2;
    expect(drawAt(880, dez).layout).toBe("row-beside");
    cleanup();
    expect(drawAt(879, dez).layout).toBe("grid2-beside");
    cleanup();
    expect(drawAt(730, both).layout).toBe("row-top");
    cleanup();
    expect(drawAt(729, both).layout).toBe("grid3-top");
  });
});

describe("5 números: limiares medidos (TX29, TX30)", () => {
  it.each([
    [1168, "row-top", "TX29"],
    [752, "row-top", "TX29"],
    [730, "row-top", "TX29"],
    [729, "grid3-top", "TX30"],
    [496, "grid3-top", "TX30"],
    [420, "grid3-top", "TX30"],
    [419, "grid2-top", "TX30"],
  ])("faixa de %i px → %s", (w, layout) => {
    expect(drawAt(w, both).layout).toBe(layout);
  });

  it("nunca há variante com rótulo ao lado", () => {
    for (const w of [1500, 1168, 752, 496, 300]) {
      const { container, unmount } = drawAt(w, both);
      expect(container.querySelector("[data-fig]").style.flexDirection).toBe("column");
      unmount();
    }
  });
});

describe("R-TX8: a faixa usa o MAIOR entre o limiar e a largura que o conteúdo pede", () => {
  /* Medidas reais, no Chrome com Geist carregado (px): rótulos 60 / 65 / 72 / 146 / 149, valores de dezembro 62 / 94 / 94 /
     101 / 101 e de perto de um milhão 62 / 109 / 109 / 109 / 109 (“R$ 999.999,99”, a largura da prancha). Em linha o
     rótulo não quebra, então cada coluna pede max(rótulo, valor): dezembro 62 + 94 + 94 + 146 + 149 = 545, e perto de um
     milhão 62 + 109 + 109 + 146 + 149 = 575; mais 4 divisores de 29 (14 + 14 + 1) e a caixa de 66 (2 de borda + 28 de
     padding + 24 do botão + 12 do recuo): 727 e 757. Em 752 px (1024 de tela) dezembro cabe em linha e perto de um
     milhão vai para 3 + 2. */
  const GEIST = { label: [60, 65, 72, 146, 149], labelMin: [60, 65, 72, 80, 82] };
  const dezValues = [62, 94, 94, 101, 101];
  const milValues = [62, 109, 109, 109, 109];
  it("dezembro com 5 números em 752 px (1024 de tela) fica em linha: 727 ≤ 752", () => {
    measure = { ...GEIST, value: dezValues };
    expect(drawAt(752, both).layout).toBe("row-top");
  });
  it("valores perto de um milhão em 752 px empurram para 3 + 2", () => {
    measure = { ...GEIST, value: milValues };
    expect(drawAt(752, both).layout).toBe("grid3-top");
  });
  it("e com 757 px a linha volta; 756 ainda não", () => {
    measure = { ...GEIST, value: milValues };
    expect(drawAt(756, both).layout).toBe("grid3-top");
    cleanup();
    expect(drawAt(757, both).layout).toBe("row-top");
  });
  it("com 4 números, rótulo ao lado: a linha pede 4 × (rótulo + 6 + valor) + 3 divisores + caixa", () => {
    /* cada item = 100 + 6 + 100 = 206; 4 × 206 + 87 + 66 = 977 > 880 → a linha só vale a partir de 977 px. */
    measure = { label: 100, labelMin: 60, value: 100 };
    expect(drawAt(900, dez).layout).toBe("grid2-beside");
    cleanup();
    expect(drawAt(976, dez).layout).toBe("grid2-beside");
    cleanup();
    expect(drawAt(977, dez).layout).toBe("row-beside");
  });
  it("a função pura confirma os limiares publicados", () => {
    expect(STRIP_THRESHOLDS).toEqual({ four: { row: 880, grid2Beside: 520 }, five: { row: 730, grid3: 420 } });
    expect(stripLayoutMode(5, 752, { row: 806 })).toBe("grid3-top");
    expect(stripLayoutMode(5, 752, { row: 726 })).toBe("row-top");
    expect(stripLayoutMode(4, 0)).toBe("row-beside");
  });
});

describe("P21: nenhuma frase negativa na faixa", () => {
  it("nem 'não é gasto' nem 'não é receita', em nenhum modo", () => {
    for (const props of [dez, nov, both]) {
      for (const w of [1168, 752, 496, 300]) {
        const { container, unmount } = drawAt(w, props);
        expect(text(container)).not.toMatch(/não é (gasto|receita)/i);
        unmount();
      }
    }
  });
  it("Empréstimo recebido não tem nota embaixo", () => {
    const { container } = drawAt(1168, nov);
    const cell = container.querySelector('[data-fig="recebido"]');
    expect(cell.children.length).toBe(2); // rótulo + valor, nada mais
  });
});

describe("estados", () => {
  it("sem dado (unknown): '—' em todos os valores, nunca R$ 0,00", () => {
    const { container } = drawAt(1168, { ...both, unknown: true });
    const values = [...container.querySelectorAll('[data-spec="TX2"]')].map((v) => v.textContent);
    expect(values).toEqual(["—", "—", "—", "—", "—"]);
  });
});

describe("duas moedas: total nulo, figura à vista como “—”", () => {
  it("showDebtPaydown/showReceived com total nulo: as duas figuras aparecem como “—”, nunca zero", () => {
    const { container } = drawAt(1168, { ...base, debtPaydown: null, received: null, showDebtPaydown: true, showReceived: true });
    const figs = [...container.querySelectorAll("[data-fig]")].map((f) => f.getAttribute("data-fig"));
    expect(figs).toEqual(["receitas", "despesas", "resultado", "abatimento", "recebido"]);
    const values = [...container.querySelectorAll('[data-spec="TX2"]')].map((v) => v.textContent);
    expect(values.slice(3)).toEqual(["—", "—"]);
  });
  it("sem a flag e sem total, a figura some (mês sem dívida)", () => {
    const { container } = drawAt(1168, { ...base, debtPaydown: null, received: null });
    expect(container.querySelector('[data-fig="abatimento"]')).toBeNull();
  });
});

describe("posição na grade (2 colunas)", () => {
  const cell = (c, k) => c.querySelector(`[data-fig="${k}"]`);
  it("5 números em 2 colunas: a 5ª vai para a linha 3; o ⌄ não ocupa figura", () => {
    const { container } = drawAt(419, both);
    expect(container.querySelector("[data-layout]").getAttribute("data-layout")).toBe("grid2-top");
    const pos = ["receitas", "despesas", "resultado", "abatimento", "recebido"].map((k) => [cell(container, k).style.gridRow, cell(container, k).style.gridColumn]);
    expect(pos).toEqual([["1", "1"], ["1", "2"], ["2", "1"], ["2", "2"], ["3", "1"]]);
  });
  it("4 números em 2 colunas: 2 × 2", () => {
    const { container } = drawAt(700, dez);
    const pos = ["receitas", "despesas", "resultado", "abatimento"].map((k) => [cell(container, k).style.gridRow, cell(container, k).style.gridColumn]);
    expect(pos).toEqual([["1", "1"], ["1", "2"], ["2", "1"], ["2", "2"]]);
  });
});

describe("mês sem dívida (TX7): a faixa de sempre", () => {
  it("3 números, sem data-layout; rótulos curtos abaixo de 652 px como hoje", () => {
    stripWidth = 600;
    const { container } = render(<TransactionsStats {...base} />);
    expect(container.querySelector("[data-layout]")).toBeNull();
    expect(container.querySelector('[data-spec="TX7"]')).not.toBeNull();
    expect(text(container)).toContain("Rec");
    expect(text(container)).not.toContain("Abatimento");
  });
  it("debtPaydown e received nulos são o mesmo que ausentes", () => {
    stripWidth = 900;
    const { container } = render(<TransactionsStats {...base} debtPaydown={null} received={null} />);
    expect(container.querySelector("[data-layout]")).toBeNull();
    expect(text(container)).toContain("Receitas");
  });
});
