// @vitest-environment jsdom
import { act, cleanup, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../data/sessionAdapter", () => ({
  isAuthenticated: vi.fn(() => false),
  getCurrentUser: vi.fn(),
  getMyOrganizations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  formatSessionApiError: vi.fn((error) => String(error?.message ?? error)),
}));
vi.mock("../../../../api/client", () => ({ handleApiError: vi.fn(() => "erro generico") }));

import { clearDebtNotice, showDebtNotice } from "../../debts/shared/debtNotice.jsx";
import { useSession } from "../useSession.js";

afterEach(async () => { clearDebtNotice(); await act(async () => { await Promise.resolve(); }); cleanup(); });

describe("useSession: encerrar a sessão tira o aviso de Dívidas (R-G15)", () => {
  it("signOut() limpa o aviso com Desfazer da pessoa que saiu", async () => {
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.isBootstrapping).toBe(false));
    showDebtNotice({ id: "s1", text: "Dívida arquivada.", undo: { run: vi.fn() }, organizationId: "org-a" });
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText("Dívida arquivada.")).toBeInTheDocument();
    await act(async () => { await result.current.signOut(); });
    await waitFor(() => expect(screen.queryByText("Dívida arquivada.")).toBeNull());
  });
});
