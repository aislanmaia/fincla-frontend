// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let clientView = { isClientView: false };
vi.mock("../../clientView/clientViewContext.js", async (orig) => ({ ...(await orig()), useClientView: () => clientView }));
vi.mock("../../../../api/passkeys", () => ({ listPasskeys: vi.fn(), deletePasskey: vi.fn() }));
vi.mock("../passkeyActions.js", async (orig) => ({ ...(await orig()), registerThisDevice: vi.fn(), resumeRegistration: vi.fn() }));

import { deletePasskey, listPasskeys } from "../../../../api/passkeys";
import { registerThisDevice, resumeRegistration } from "../passkeyActions.js";
import { PASSKEYS_CHANGED_EVENT } from "../passkeyEvents.js";
import { PasskeySettings } from "../PasskeySettings.jsx";

const ITEMS = [
  { id: "p1", name: "iPhone", created_at: "2026-03-05T12:00:00Z", last_used_at: "2026-11-20T12:00:00Z" },
  { id: "p2", name: "Mac", created_at: "2026-04-10T12:00:00Z", last_used_at: null },
];

beforeEach(() => {
  clientView = { isClientView: false };
  vi.clearAllMocks();
  window.PublicKeyCredential = function PublicKeyCredential() {};
  vi.mocked(listPasskeys).mockResolvedValue(ITEMS);
});
afterEach(() => { cleanup(); delete window.PublicKeyCredential; });

describe("PasskeySettings", () => {
  it("lists the devices with dates and usage", async () => {
    render(<PasskeySettings />);
    expect(await screen.findByText("iPhone")).toBeTruthy();
    expect(screen.getByText("Entrar sem senha")).toBeTruthy();
    expect(screen.getByText("Use Face ID, digital ou a trava de tela do aparelho.")).toBeTruthy();
    expect(screen.getByText(/Cadastrado em 05\/03\/2026 · Último uso 20\/11/)).toBeTruthy();
    expect(screen.getByText(/Cadastrado em 10\/04\/2026 · Ainda não usado/)).toBeTruthy();
  });

  it("removing asks for confirmation first", async () => {
    vi.mocked(deletePasskey).mockResolvedValue();
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Remover iPhone" }));
    expect(screen.getByText("Remover este aparelho? Ele deixará de entrar sem senha.")).toBeTruthy();
    expect(deletePasskey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(deletePasskey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remover iPhone" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover aparelho" }));
    await waitFor(() => expect(screen.queryByText("iPhone")).toBeNull());
    expect(deletePasskey).toHaveBeenCalledWith("p1");
    expect(screen.getByText("Mac")).toBeTruthy();
  });

  it("activating adds the new device to the list", async () => {
    vi.mocked(listPasskeys).mockResolvedValue([]);
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p9", name: "Android", created_at: "2026-12-09T12:00:00Z", last_used_at: null });
    render(<PasskeySettings />);
    expect(await screen.findByText("Nenhum aparelho cadastrado ainda.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ativar neste aparelho" }));
    expect(await screen.findByText("Android")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Aparelho ativado.");
  });

  it("InvalidStateError becomes 'already registered'; cancelling the system prompt is silent", async () => {
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "InvalidStateError" }));
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Ativar neste aparelho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este aparelho já está cadastrado.");

    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "NotAllowedError" }));
    fireEvent.click(screen.getByRole("button", { name: "Ativar neste aparelho" }));
    await waitFor(() => expect(registerThisDevice).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("without WebAuthn shows the explanation and no activate button", async () => {
    delete window.PublicKeyCredential;
    render(<PasskeySettings />);
    expect(screen.getByText("Este navegador não permite entrar sem senha.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ativar neste aparelho" })).toBeNull();
  });

  it("is hidden in the consultant's client view and does not call the backend", () => {
    clientView = { isClientView: true };
    const { container } = render(<PasskeySettings />);
    expect(container).toBeEmptyDOMElement();
    expect(listPasskeys).not.toHaveBeenCalled();
  });

  it("asks for the password when registration requires it and continues after it is sent", async () => {
    vi.mocked(listPasskeys).mockResolvedValue([]);
    vi.mocked(registerThisDevice).mockImplementation(async ({ requestPassword }) => {
      expect(await requestPassword({ incorrect: false })).toBe("s3nha");
      return { id: "p9", name: "Android", created_at: "2026-12-09T12:00:00Z", last_used_at: null };
    });
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Ativar neste aparelho" }));
    fireEvent.change(await screen.findByLabelText("Senha atual"), { target: { value: "s3nha" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText("Android")).toBeTruthy();
    expect(screen.queryByLabelText("Senha atual")).toBeNull();
  });

  it("shows 'Senha incorreta' on a wrong password and quietly aborts on Cancelar", async () => {
    vi.mocked(listPasskeys).mockResolvedValue([]);
    vi.mocked(registerThisDevice).mockImplementation(async ({ requestPassword }) => {
      await requestPassword({ incorrect: false });
      const second = await requestPassword({ incorrect: true });
      if (second == null) throw Object.assign(new Error("cancelled"), { name: "AbortError" });
    });
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Ativar neste aparelho" }));
    fireEvent.change(await screen.findByLabelText("Senha atual"), { target: { value: "errada" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText("Senha incorreta")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByLabelText("Senha atual")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Ativar neste aparelho" })).toBeTruthy();
  });

  it("rereads the list when the server may have changed it (password change)", async () => {
    render(<PasskeySettings />);
    await screen.findByText("iPhone");
    vi.mocked(listPasskeys).mockResolvedValue([]);
    window.dispatchEvent(new CustomEvent(PASSKEYS_CHANGED_EVENT));
    expect(await screen.findByText("Nenhum aparelho cadastrado ainda.")).toBeTruthy();
    expect(screen.queryByText("iPhone")).toBeNull();
  });

  it("offers 'Tocar para continuar' after an expired gesture and resumes with the stored options", async () => {
    vi.mocked(listPasskeys).mockResolvedValue([]);
    const ceremony = { challenge_id: "c1", options: {} };
    vi.mocked(registerThisDevice).mockRejectedValueOnce(Object.assign(new Error("x"), { name: "NotAllowedError", gestureLost: true, pendingCeremony: ceremony }));
    vi.mocked(resumeRegistration).mockResolvedValue({ id: "p9", name: "iPhone", created_at: "2026-12-09T12:00:00Z", last_used_at: null });
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Ativar neste aparelho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para abrir a biometria. Toque de novo.");
    fireEvent.click(screen.getByRole("button", { name: "Tocar para continuar" }));
    expect(await screen.findByText("iPhone")).toBeTruthy();
    expect(resumeRegistration).toHaveBeenCalledWith(ceremony);
    expect(registerThisDevice).toHaveBeenCalledTimes(1);
  });

  it("clears the load error after a successful activation", async () => {
    vi.mocked(listPasskeys).mockRejectedValue(new Error("down"));
    vi.mocked(registerThisDevice).mockResolvedValue({ id: "p9", name: "Android", created_at: "2026-12-09T12:00:00Z", last_used_at: null });
    render(<PasskeySettings />);
    expect(await screen.findByText("Não foi possível carregar seus aparelhos agora.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ativar neste aparelho" }));
    await screen.findByText("Android");
    expect(screen.queryByText("Não foi possível carregar seus aparelhos agora.")).toBeNull();
  });

  it("clears the load error after a successful removal", async () => {
    vi.mocked(listPasskeys).mockResolvedValueOnce(ITEMS);
    render(<PasskeySettings />);
    await screen.findByText("iPhone");
    // A later reread fails, then a removal succeeds.
    vi.mocked(listPasskeys).mockRejectedValue(new Error("down"));
    window.dispatchEvent(new CustomEvent(PASSKEYS_CHANGED_EVENT));
    await screen.findByText("Não foi possível carregar seus aparelhos agora.");
    vi.mocked(deletePasskey).mockResolvedValue();
    fireEvent.click(screen.getByRole("button", { name: "Remover iPhone" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover aparelho" }));
    await waitFor(() => expect(screen.queryByText("Não foi possível carregar seus aparelhos agora.")).toBeNull());
  });

  it("reads dates without a time zone as UTC (night in Fortaleza stays on the same day)", async () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/Fortaleza";
    try {
      vi.mocked(listPasskeys).mockResolvedValue([
        { id: "p1", name: "iPhone", created_at: "2026-12-10T01:30:00", last_used_at: "2026-12-10T01:30:00+00:00" },
      ]);
      render(<PasskeySettings />);
      expect(await screen.findByText(/Cadastrado em 09\/12\/2026 · Último uso 09\/12/)).toBeTruthy();
    } finally {
      if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous;
    }
  });
});
