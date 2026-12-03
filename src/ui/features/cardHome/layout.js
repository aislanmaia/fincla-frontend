import { SPACE } from "../../tokens";
import { layoutBand, showcasePageSize } from "../cards/model/wallet.js";

/**
 * Layout da tela inicial de Cartões (SPEC N41, N42, §2.B). Funções puras: nada aqui mede a tela.
 * A largura entra como número e sai a faixa; a medida da vitrine entra como área e sai quantos cartões cabem.
 */

/** Os blocos da tela. Toda faixa mostra os mesmos; o que muda é a arrumação (as telas largas não ganham nem perdem bloco). */
export const HOME_BLOCKS = Object.freeze(["payable", "tiles", "attention", "wallet", "recent", "focused", "upcoming"]);

/** N42: faixa pela largura do conteúdo. Largura que não é um número positivo cai na do computador. */
export function homeBandOf(width) {
  return Number.isFinite(width) && width > 0 ? layoutBand(width) : "desktop";
}

const WALLET_W = 380; // tokens-ok: coluna da carteira (TI.21)
const SIDE_W = 480; // tokens-ok: coluna direita das telas de 1920 (TI.04)

const col = (blocks, size) => ({ blocks, ...size });

/**
 * Arrumação dos blocos por faixa (TI.04, TI.13, TI.15, TI.21, TI.39, TI.58, TI.67). `rows[].columns[]` (`width` fixa ou `flex`)
 * ou `rows[].cells` (grade de 3 colunas do computador). Celular e tablet empilham (768–1279 só "não quebra", fincla-frontend#411).
 */
export function homeArrangement(band) {
  if (band === "desktop") {
    return {
      band,
      rows: [
        { kind: "grid", template: "minmax(0,1.9fr) minmax(0,0.9fr) minmax(0,1.5fr)", gap: SPACE[14], cells: ["payable", "tiles", "attention"] },
        { kind: "flex", gap: SPACE[24], columns: [col(["wallet", "recent"], { width: WALLET_W }), col(["focused", "upcoming"], { flex: 1 })] },
      ],
    };
  }
  if (band === "three-columns") {
    return {
      band,
      rows: [
        { kind: "flex", gap: SPACE[24], columns: [col(["wallet", "recent"], { width: WALLET_W }), col(["focused", "upcoming"], { flex: 1 }), col(["payable", "attention", "tiles"], { width: SIDE_W })] },
      ],
    };
  }
  if (band === "two-bands") {
    return {
      band,
      rows: [
        { kind: "flex", gap: SPACE[24], columns: [col(["wallet"], { width: WALLET_W }), col(["focused"], { flex: 1.6 }), col(["payable", "attention"], { flex: 1 })] },
        { kind: "flex", gap: SPACE[24], columns: [col(["upcoming"], { flex: 1.6 }), col(["recent"], { flex: 1 }), col(["tiles"], { width: WALLET_W })] },
      ],
    };
  }
  // Tablet e celular: uma coluna. No celular o resumo "A pagar" vira a linha TI.11 e os tiles vão para dentro da folha TI.12.
  const order = band === "mobile" ? ["payable", "attention", "wallet", "focused", "upcoming", "recent", "tiles"] : ["payable", "tiles", "attention", "wallet", "focused", "upcoming", "recent"];
  return { band, rows: [{ kind: "stack", gap: band === "mobile" ? SPACE[8] : SPACE[16], cells: order }] };
}

/** Todos os blocos de uma arrumação, na ordem em que aparecem. */
export function blocksOf(arrangement) {
  return arrangement.rows.flatMap((row) => (row.cells ? row.cells : row.columns.flatMap((c) => c.blocks)));
}

// Insets da vitrine (TI.75): grade a 48 dos lados, topo 88, base 24; pad 28 72 28 28.
const SHOWCASE_INSET = { horizontal: 196, vertical: 168 }; // tokens-ok: 48+48+28+72 (largura) e 88+24+28+28 (altura) da SPEC TI.75

/** Área da grade da vitrine a partir da janela (usada até a medida real chegar e no jsdom). */
export function showcaseAreaFromViewport(viewportWidth, viewportHeight) {
  return { areaWidth: Math.max(0, viewportWidth - SHOWCASE_INSET.horizontal), areaHeight: Math.max(0, viewportHeight - SHOWCASE_INSET.vertical) };
}

/** N41: cartões por página. `measured` vale quando traz largura e altura > 0; senão vale `fallback` (a janela). */
export function showcasePerPage(measured, fallback = null) {
  const usable = measured && measured.areaWidth > 0 && measured.areaHeight > 0 ? measured : fallback ?? { areaWidth: 0, areaHeight: 0 };
  return showcasePageSize(usable);
}

/** Colunas × linhas da grade da vitrine (TI.75): colunas de até 380 com vão 24; as linhas completam a página de `showcasePerPage`. */
export function showcaseGrid(measured, fallback = null) {
  const area = measured && measured.areaWidth > 0 && measured.areaHeight > 0 ? measured : fallback ?? { areaWidth: 0, areaHeight: 0 };
  const perPage = showcasePageSize(area);
  const cols = area.areaWidth > 0 ? Math.max(1, Math.ceil((area.areaWidth + 24) / (380 + 24))) : 4; // tokens-ok: vão 24 e cartão 380 da vitrine (TI.75)
  return { perPage, cols, rows: Math.ceil(perPage / cols) };
}
