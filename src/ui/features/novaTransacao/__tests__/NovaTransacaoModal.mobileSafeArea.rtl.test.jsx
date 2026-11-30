// @vitest-environment jsdom
/**
 * Celular em pé: o rodapé da folha ("Continuar →") não pode entrar na zona da barrinha de início do iPhone.
 * O recuo vem do aparelho (`env(safe-area-inset-bottom)`, 0 no navegador e no desktop) somado ao respiro de antes.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../api/creditCards", async () => {
  const actual = await vi.importActual("../../../../api/creditCards");
  return { ...actual, listCreditCards: vi.fn(() => Promise.resolve([])) };
});

import { NovaTransacaoModal } from "../NovaTransacaoModal.jsx";

afterEach(cleanup);

const renderModal = (isMobile) => render(
  <NovaTransacaoModal open onClose={() => {}} onSave={() => {}} isMobile={isMobile} organizationId="11111111-1111-4111-8111-111111111111" dataMode="live" />,
);

describe("NovaTransacaoModal — área segura de baixo no celular", () => {
  it("o rodapé da folha soma a área segura de baixo ao respiro de 14 px", () => {
    renderModal(true);
    const footer = screen.getByRole("button", { name: /Continuar/ }).closest("div[style*='border-top']");
    expect(footer.style.paddingBottom).toMatch(/14px \+ .*safe-area-inset-bottom/);
  });

  it("a folha nunca passa da área segura de cima", () => {
    renderModal(true);
    const sheet = screen.getByRole("dialog").querySelector("div[style*='94dvh'], div[style*='safe-area-inset-top']");
    expect(sheet.getAttribute("style")).toMatch(/safe-area-inset-top/);
  });

  it("no computador nada muda (sem área segura)", () => {
    renderModal(false);
    expect(document.body.innerHTML).not.toMatch(/safe-area-inset-bottom/);
  });
});
