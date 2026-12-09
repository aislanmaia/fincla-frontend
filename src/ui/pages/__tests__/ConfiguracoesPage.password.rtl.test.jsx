// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }) => select({ location: { pathname: "/profile/account" } }),
}));
vi.mock("../../../api/auth", () => ({ changePassword: vi.fn() }));
vi.mock("../../../api/passkeys", () => ({ listPasskeys: vi.fn(), deletePasskey: vi.fn() }));

import { changePassword } from "../../../api/auth";
import { listPasskeys } from "../../../api/passkeys";
import { ConfiguracoesPage } from "../ConfiguracoesPage.jsx";

const user = { first_name: "Ana", last_name: "Lima", email: "ana@x.com", role: "owner", subscription: { plan: "pro" } };
const NOTE = "Ao trocar a senha, as biometrias cadastradas são removidas e precisam ser ativadas de novo.";

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.PublicKeyCredential = function PublicKeyCredential() {};
  vi.mocked(listPasskeys).mockResolvedValue([{ id: "p1", name: "iPhone", created_at: "2026-03-05T12:00:00Z", last_used_at: null }]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); delete window.PublicKeyCredential; });

describe("ConfiguracoesPage: change password and biometrics", () => {
  it("warns that biometrics are removed, and rereads the list after a successful change", async () => {
    vi.mocked(changePassword).mockResolvedValue({});
    render(<ConfiguracoesPage currentUser={user} />);
    await screen.findByText("iPhone");
    expect(screen.queryByText(NOTE)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Alterar Senha/ }));
    expect(screen.getByText(NOTE)).toBeTruthy();

    const [atual, nova, conf] = document.querySelectorAll("input[type='password']");
    fireEvent.change(atual, { target: { value: "antiga" } });
    fireEvent.change(nova, { target: { value: "nova-senha-1" } });
    fireEvent.change(conf, { target: { value: "nova-senha-1" } });
    vi.mocked(listPasskeys).mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Salvar senha" }));

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith("antiga", "nova-senha-1"));
    expect(await screen.findByText("Nenhum aparelho cadastrado ainda.")).toBeTruthy();
    expect(screen.queryByText("iPhone")).toBeNull();
  });
});
