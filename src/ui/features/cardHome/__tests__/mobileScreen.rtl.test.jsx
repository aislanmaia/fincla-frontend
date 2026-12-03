// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { clearRequestMemory } from "../../cards/model/hooks/requestKey.js";
import { installHttp, money, ok } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { CardHomePage } from "../CardHomePage.jsx";
import { TODAY, massRoutes, principal } from "./homeMass.js";

let http;
beforeEach(() => { clearRequestMemory(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(TODAY); window.innerWidth = 390; window.innerHeight = 844; });
afterEach(() => { cleanup(); http?.uninstall(); vi.useRealTimers(); delete window.matchMedia; });

const mount = (props = {}) => render(<CardHomePage organizationId="org-1" isMobile navigate={() => {}} {...props} />);
const plain = (s) => s.replace(/ /g, " ").replace(/\s+/g, " ").trim();
const line = async () => screen.findByRole("button", { name: /A pagar até/ });
const slots = () => [...document.querySelectorAll("[data-slot-block]")].map((el) => el.dataset.slotBlock);

describe("celular: a mesma tela em uma coluna (TI.03, TI.11, TI.21, TI.56, TI.20, TI.66, TI.71)", () => {
  it("blocos na ordem da prancha: resumo, carteira, fatura, avisos, parcelas, compras; os tiles não ficam na página", async () => {
    http = installHttp(massRoutes());
    mount();
    await line();
    expect(slots()).toEqual(["payable", "wallet", "focused", "attention", "upcoming", "recent"]);
    expect(screen.queryByText("Comprometido em parcelas")).toBeNull();
  });

  it("o resumo é uma linha de 44 com o gabarito: A pagar até 07/12 · R$ 3.119,19 · 3 faturas ›", async () => {
    http = installHttp(massRoutes());
    mount();
    const btn = await line();
    expect(plain(btn.textContent)).toBe("A pagar até 07/12 · R$ 3.119,19 · 3 faturas ›");
    expect(btn.style.minHeight).toBe("44px");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Cartões");
  });
});

describe("folha do total (TI.12)", () => {
  it("abre com o total, as faturas depois, a barra e os dois tiles (R$ 5.855,92 até jul/27); Fechar fecha e devolve o foco à linha", async () => {
    http = installHttp(massRoutes());
    mount();
    const btn = await line();
    btn.focus();
    fireEvent.click(btn);
    const sheet = await screen.findByRole("dialog");
    const t = plain(sheet.textContent);
    expect(t).toContain("A pagar até 07/12 · 3 faturas");
    expect(t).toContain("R$ 3.119,19");
    expect(t).toContain("+ R$ 529,41 · Loja · 17/12 (aberta)");
    expect(t).toContain("Próximo vencimento");
    expect(t).toContain("02/12 · Travel");
    expect(t).toContain("Comprometido em parcelas");
    expect(t).toContain("R$ 5.855,92");
    expect(within(sheet).getByLabelText("Divisão por cartão")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 2000 });
    expect(document.activeElement).toBe(btn);
  });

  it("Esc também fecha, e a folha não existe antes do toque", async () => {
    http = installHttp(massRoutes());
    mount();
    const btn = await line();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(btn);
    await screen.findByRole("dialog");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 2000 });
  });

  it("duas moedas: um total por moeda na folha, nunca a soma", async () => {
    const usd = { ...principal, id: 4, public_id: "p4", description: "Dólar", last4: "5555", currency: "USD" };
    http = installHttp(massRoutes({
      cards: ok([principal, usd]),
      overdue: ok({ count: 0, total_amount: null, by_currency: [], oldest_due_date: null, items: [] }),
      future: ok({ total_amount: money(0), installments: [] }),
    }).concat([
      { match: /\/credit-cards\/4\/invoices\/current$/, reply: () => ok({ id: 40, month: "2026-11", status: "open", closing_date: "2026-11-30", due_date: "2026-12-07", total_amount: { amount: "312.40", currency: "USD" }, is_overdue: false }) },
    ]));
    mount();
    const btn = await line();
    fireEvent.click(btn);
    const sheet = await screen.findByRole("dialog");
    const t = plain(sheet.textContent);
    expect(t).toContain("R$ 1.638,25");
    expect(t).toContain("US$ 312,40");
    expect(t).not.toContain("1.950");
  });
});

describe("carteira no celular (TI.35, TI.35a, TI.37)", () => {
  it("links 'Adicionar cartão' e 'Ver todos os cartões (3) →' com alvo de 44 e a dica do gesto", async () => {
    http = installHttp(massRoutes());
    mount();
    await line();
    const add = screen.getByRole("button", { name: "+ Adicionar cartão" });
    const all = screen.getByRole("button", { name: "Ver todos os cartões (3) →" });
    expect(add.style.minHeight).toBe("44px");
    expect(all.style.minHeight).toBe("44px");
    expect(screen.getByText("ou segure / arraste a carteira para baixo")).toBeTruthy();
  });

  it("com 1 cartão: 'Adicionar outro cartão', sem 'Ver todos' e sem a dica do gesto", async () => {
    http = installHttp(massRoutes({ cards: ok([principal]) }));
    mount();
    await line();
    expect(screen.getByRole("button", { name: "+ Adicionar outro cartão" }).style.minHeight).toBe("44px");
    expect(screen.queryByText(/Ver todos os cartões/)).toBeNull();
    expect(screen.queryByText("ou segure / arraste a carteira para baixo")).toBeNull();
  });
});
