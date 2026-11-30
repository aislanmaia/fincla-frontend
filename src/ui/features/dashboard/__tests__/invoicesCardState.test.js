import { describe, expect, it } from "vitest";
import { invoicesCardState } from "../invoicesView.js";

const E = [{ cardId: "a" }];

describe("invoicesCardState", () => {
  it.each([
    ["idle (sem organização) não mostra o card", { status: "idle", entries: [], cardCount: null, failedCards: 0 }, "hidden"],
    ["carregando", { status: "loading", entries: [], cardCount: null, failedCards: 0 }, "loading"],
    ["carregando mesmo com entradas velhas", { status: "loading", entries: E, cardCount: 1, failedCards: 0 }, "loading"],
    ["a lista de cartões falhou", { status: "error", entries: [], cardCount: null, failedCards: 0 }, "error"],
    ["sem nenhum cartão", { status: "ready", entries: [], cardCount: 0, failedCards: 0 }, "no-card"],
    ["tem cartões, nenhuma fatura a pagar", { status: "ready", entries: [], cardCount: 2, failedCards: 0 }, "none-due"],
    ["com faturas a pagar", { status: "ready", entries: E, cardCount: 2, failedCards: 0 }, "invoices"],
    ["todos os cartões falharam (um)", { status: "ready", entries: [], cardCount: 1, failedCards: 1 }, "error"],
    ["todos os cartões falharam (três)", { status: "ready", entries: [], cardCount: 3, failedCards: 3 }, "error"],
    ["falha parcial com faturas", { status: "ready", entries: E, cardCount: 3, failedCards: 1 }, "partial"],
    ["falha parcial sem nenhuma fatura", { status: "ready", entries: [], cardCount: 3, failedCards: 2 }, "partial"],
    ["leitura guardada sem a contagem de cartões: ainda não se sabe", { status: "ready", entries: [], failedCards: 0 }, "loading"],
    ["leitura guardada sem contagem, mas com faturas", { status: "ready", entries: E, failedCards: 0 }, "invoices"],
  ])("%s", (_name, input, kind) => {
    expect(invoicesCardState(input)).toBe(kind);
  });
});
