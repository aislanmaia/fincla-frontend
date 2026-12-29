/** @vitest-environment jsdom */
/** A cor do cartão no cadastro (sugestão da paleta + escolha) e na edição (seletor no lugar do campo de texto). */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { CARD_COLOR_CHOICES } from "../../../../api/cardColor.ts";
import { CreateCardDialog } from "../CreateCardDialog.jsx";
import { EditCardDialog } from "../EditCardDialog.jsx";

const ORG = "12121212-1212-4212-8212-121212121212";
const server = setupServer(
  http.get(`*/v1/organizations/${ORG}`, () => HttpResponse.json({ id: ORG, name: "Org", base_currency: "BRL" })),
  http.get("*", () => HttpResponse.json({ detail: "fora do escopo" }, { status: 503 })),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => { server.resetHandlers(); cleanup(); });
afterAll(() => server.close());

const [roxo, azul, ambar] = CARD_COLOR_CHOICES.map((c) => c.hex);

async function fillNewCard(user) {
  await user.type(screen.getByPlaceholderText(/Nubank, Itaú/), "Nubank");
  await user.type(screen.getByPlaceholderText(/Nubank Roxinho/), "Roxinho");
  await user.type(screen.getByPlaceholderText("1234"), "4821");
  await user.type(screen.getByPlaceholderText("0,00"), "800000");
  await user.type(screen.getByPlaceholderText("ex: 10"), "5");
  await user.type(screen.getByPlaceholderText("ex: 3"), "28");
}

describe("CreateCardDialog — cor do cartão", () => {
  it("sugere a primeira cor da paleta que nenhum cartão usa e envia essa cor", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<CreateCardDialog organizationId={ORG} isMobile={false} onCreate={onCreate} onClose={() => {}} existingCards={[{ id: 1, last4: "1111", color: roxo }]} />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "Cor Azul" })).toBeChecked());
    await fillNewCard(user);
    await user.click(screen.getAllByRole("button", { name: "Adicionar cartão" }).at(-1));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ color: azul })));
  });

  it("a cor escolhida vai no cadastro", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<CreateCardDialog organizationId={ORG} isMobile={false} onCreate={onCreate} onClose={() => {}} existingCards={[]} />);
    await user.click(screen.getByRole("radio", { name: "Cor Âmbar" }));
    await fillNewCard(user);
    await user.click(screen.getAllByRole("button", { name: "Adicionar cartão" }).at(-1));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ color: ambar })));
  });
});

describe("EditCardDialog — cor do cartão", () => {
  const card = { id: 7, brand: "Visa", description: "Azul", last4: "7112", credit_limit: 5000, due_day: 10, closing_day: 3, color: roxo };
  it("mostra a cor atual marcada e salva a nova escolha", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EditCardDialog card={card} organizationId="org" isMobile={false} onSave={onSave} onClose={() => {}} />);
    expect(screen.getByRole("radio", { name: "Cor Roxo" })).toBeChecked();
    expect(screen.queryByPlaceholderText("#RRGGBB")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Cor Âmbar" }));
    await user.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ color: ambar }));
  });
});
