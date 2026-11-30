import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { DESKTOP_CHROME_HEIGHT, DESKTOP_PAD_X, DESKTOP_TOPBAR_HEIGHT, mainScrollStyle } from "../mainScroll.js";

/**
 * A área de conteúdo do shell (a região que rola). Na tela que ocupa a altura que sobra (a tela
 * inicial do Conciliar extrato, no computador), ela vira coluna flex: o aviso de acesso (AccessNotice)
 * fica em cima e a página ocupa só o que sobra DEPOIS dele, sem a tela passar a rolar por causa do
 * aviso (G3 achado 9). Com conteúdo maior, a região continua rolando.
 */
// Laterais: o shell soma a área segura do aparelho (entalhe com ele deitado; 0 em pé) ao respiro.
const R = "env(safe-area-inset-right, 0px)";
const L = "env(safe-area-inset-left, 0px)";
const px = (n, inset) => (n === 0 ? inset : `calc(${n}px + ${inset})`);

describe("mainScrollStyle", () => {
  it("tela que ocupa a altura que sobra: coluna flex que continua rolando", () => {
    const s = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: true, isMobile: false });
    expect(s.display).toBe("flex");
    expect(s.flexDirection).toBe("column");
    expect(s.overflowY).toBe("auto");
    expect(s.padding).toBe(`20px ${px(32, R)} 40px 32px`);
  });

  it("demais telas do computador: como sempre (bloco que rola, sem flex)", () => {
    const s = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: false });
    expect(s.display).toBeUndefined();
    expect(s.overflowY).toBe("auto");
    expect(s.overflowX).toBe("hidden");
    expect(s.flex).toBe(1);
    expect(s.minHeight).toBe(0);
  });

  it("Transações no celular (rola por conta própria): coluna flex sem rolagem, como antes", () => {
    const s = mainScrollStyle({ selfScrolling: true, ledger: false, fillsHeight: false, isMobile: true });
    expect(s).toMatchObject({ display: "flex", flexDirection: "column", overflowY: "hidden", overflowX: "clip", padding: `14px ${px(14, R)} 0 ${px(14, L)}` });
    expect(mainScrollStyle({ selfScrolling: true, ledger: true, fillsHeight: false, isMobile: true }).padding).toBe(`0 ${R} 0 ${L}`);
    expect(mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: true }).padding).toBe(`14px ${px(14, R)} 40px ${px(14, L)}`);
  });

  it("celular: o topo do conteúdo desce só a área segura do aparelho (sem piso de 47 px) mais o respiro e, nas telas de dentro, a barra de 44 px", () => {
    const main = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: true, mobileTop: "large" });
    expect(main.padding).toBe(`calc(env(safe-area-inset-top, 0px) + 16px) ${px(14, R)} 40px ${px(14, L)}`);
    const inner = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: true, mobileTop: "compact" });
    expect(inner.padding).toBe(`calc(env(safe-area-inset-top, 0px) + 44px + 14px) ${px(14, R)} 40px ${px(14, L)}`);
    const own = mainScrollStyle({ selfScrolling: true, ledger: false, fillsHeight: false, isMobile: true, mobileTop: "compact" });
    expect(own.padding).toBe(`calc(env(safe-area-inset-top, 0px) + 44px + 14px) ${px(14, R)} 0 ${px(14, L)}`);
    const ledger = mainScrollStyle({ selfScrolling: true, ledger: true, fillsHeight: false, isMobile: true, mobileTop: "compact" });
    expect(ledger.padding).toBe(`calc(env(safe-area-inset-top, 0px) + 44px) ${R} 0 ${L}`);
  });

  it("nenhum padding do celular carrega piso fixo de 47 px", () => {
    for (const mobileTop of ["large", "compact"]) for (const selfScrolling of [false, true]) {
      expect(String(mainScrollStyle({ selfScrolling, ledger: false, fillsHeight: false, isMobile: true, mobileTop }).padding)).not.toMatch(/47|max\(/);
    }
  });

  it("coerência: o espaço reservado bate com a barra visível (grande = só área segura; compacta = área segura + 44 + respiro)", () => {
    const pad = (mobileTop, selfScrolling = false) => mainScrollStyle({ selfScrolling, ledger: false, fillsHeight: false, isMobile: true, mobileTop }).padding.split(" calc(14px")[0];
    // Título grande: a barra só aparece depois de rolar, então nada de faixa vazia (nem 44 px de barra) no topo.
    expect(pad("large")).not.toContain("44px");
    expect(pad("large", true)).not.toContain("44px");
    expect(mainScrollStyle({ selfScrolling: true, ledger: false, fillsHeight: false, isMobile: true, mobileTop: "large" }).padding).toBe(`calc(env(safe-area-inset-top, 0px) + 16px) ${px(14, R)} 0 ${px(14, L)}`);
    // Barra compacta sempre visível: o conteúdo começa abaixo dela.
    expect(pad("compact")).toContain("+ 44px");
    expect(pad("compact", true)).toContain("+ 44px");
  });

  it("o App usa este estilo e liga a tela à página que estica (fillMin)", () => {
    const app = fs.readFileSync(path.resolve(__dirname, "..", "..", "App.jsx"), "utf8");
    expect(app).toMatch(/style=\{mainScrollStyle\(\{[^}]*fillsHeight[^}]*\}\)\}/);
    expect(app).toMatch(/const fillsHeight = !selfScrollingScreen && fillsAvailableHeight\(pathname, isMobile\)/);
    expect(app).toMatch(/<(?:BootAware)?PageEnter [^>]*fillMin=\{fillsHeight\}/);
  });
});

describe("medidas do shell do computador (compartilhadas)", () => {
  it("barra de 64 + respiro de 20 em cima e 40 embaixo = 124; padding lateral de 32", () => {
    expect(DESKTOP_TOPBAR_HEIGHT).toBe(64);
    expect(DESKTOP_CHROME_HEIGHT).toBe(124);
    expect(DESKTOP_PAD_X).toBe(32);
    expect(mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: false }).padding).toBe(`20px ${px(32, R)} 40px 32px`);
  });

  it("Transações e Relatórios usam as constantes, não números soltos de uma barra antiga", () => {
    const read = (f) => fs.readFileSync(path.resolve(__dirname, "../../pages", f), "utf8");
    const tx = read("TransacoesPage.jsx");
    expect(tx).toContain("DESKTOP_CHROME_HEIGHT");
    expect(tx).not.toContain("100dvh - 116px");
    const rel = read("RelatoriosPage.jsx");
    expect(rel).toContain("DESKTOP_PAD_X");
    expect(rel).not.toContain("195 - 56");
  });
});

describe("áreas seguras laterais (aparelho deitado)", () => {
  it("computador: o menu lateral absorve o entalhe da esquerda; só a direita recua; celular: os dois lados", () => {
    const desk = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: false }).padding;
    expect(desk).toContain(R);
    expect(desk).not.toContain(L);
    const mob = mainScrollStyle({ selfScrolling: false, ledger: false, fillsHeight: false, isMobile: true }).padding;
    expect(mob).toContain(R);
    expect(mob).toContain(L);
  });

  it("nenhuma medida lateral carrega piso fixo: o retrato (insets 0) fica como antes", () => {
    for (const isMobile of [true, false]) for (const selfScrolling of [true, false]) {
      expect(String(mainScrollStyle({ selfScrolling, ledger: false, fillsHeight: false, isMobile }).padding)).not.toMatch(/47|max\(/);
    }
  });

  it("as barras fixas e folhas que tocam as bordas usam SAFE_LEFT/SAFE_RIGHT", () => {
    const read = (f) => fs.readFileSync(path.resolve(__dirname, "../..", f), "utf8");
    for (const f of ["layouts/Sidebar.jsx", "layouts/Topbar.jsx", "layouts/MobileTopBar.jsx", "layouts/BottomTabBar.jsx", "components/BottomSheet.jsx", "components/SideDrawer.jsx"]) {
      expect(read(f), f).toMatch(/SAFE_(LEFT|RIGHT)/);
    }
  });
});
