// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** O encaixe do `App`: em 390 o topo e a barra de baixo do celular; em 768 a sidebar e o topo do computador. */
let pathname = "/dashboard";
const NAVIGATE = vi.hoisted(() => () => {});
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => NAVIGATE,
  useRouterState: ({ select }) => select({ location: { pathname, searchStr: "", search: {} } }),
  Outlet: () => <div data-testid="outlet" />,
  useParams: () => ({}),
  useSearch: () => ({}),
}));
// A MESMA sessão a cada render: uma nova a cada chamada refaz os efeitos do App em laço.
const SESSION = vi.hoisted(() => ({
  isAuthenticated: true, isBootstrapping: false, onboardingRequired: false, error: null, activeOrgId: "org-1",
  organizations: [{ organization: { id: "org-1", name: "Casa" }, membership: { role: "owner" } }],
  user: { first_name: "Maria", last_name: "Silva", email: "m@x.com", subscription: { is_entitled: true, status: "active", features: [] } },
  refreshAccess: () => {}, signIn: () => {}, signOut: () => {}, requestPasswordReset: () => {}, resetPasswordWithToken: () => {}, completeOnboarding: () => {},
}));
vi.mock("../features/auth/useSession.js", () => ({ useSession: () => SESSION }));
vi.mock("../features/onboarding/useFirstStepsLiveStatus.js", () => ({ useFirstStepsLiveStatus: () => ({ completedTx: false, completedBudget: false }) }));
vi.mock("../routing/useAuthRedirects.js", () => ({ useAuthRedirects: () => {} }));
vi.mock("../routing/useFinclaDocumentTitle.js", () => ({ useFinclaDocumentTitle: () => {} }));
vi.mock("../money/useCurrencyRegistry.js", () => ({ ensureCurrencyRegistry: () => {} }));
vi.mock("../features/novaTransacao/useTransactionModalController.js", () => ({
  useTransactionModalController: () => ({ txModalOpen: false, novaRecorrenciaModal: null, modalPreConfig: null, setModalPreConfig: vi.fn(), openTxModal: vi.fn(), closeTxModal: vi.fn() }),
}));
vi.mock("../features/novaTransacao/NovaTransacaoModal.jsx", () => ({ NovaTransacaoModal: () => null }));

import App from "../App.jsx";

const setWidth = (w) => Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });
beforeEach(() => { pathname = "/dashboard"; });
afterEach(() => { cleanup(); setWidth(1024); });

describe("<App> shell", () => {
  it("390 px: bottom tab bar + MobileTopBar; no Sidebar and no desktop Topbar", () => {
    setWidth(390);
    render(<App />);
    expect(screen.getByRole("navigation", { name: "Navegação principal" })).toBeInTheDocument();
    expect(screen.getByTestId("mobile-top-bar")).toBeInTheDocument();
    expect(screen.queryByText("Buscar ou navegar…")).toBeNull();
    expect(screen.queryByRole("button", { name: /Conta de Maria/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Recorrências" })).toBeNull(); // item da sidebar (a de "Mais" é outra folha)
  });

  it("768 px: Sidebar + desktop Topbar; no bottom bar and no MobileTopBar", () => {
    setWidth(768);
    render(<App />);
    expect(screen.queryByRole("navigation", { name: "Navegação principal" })).toBeNull();
    expect(screen.queryByTestId("mobile-top-bar")).toBeNull();
    expect(screen.getByText("Buscar ou navegar…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Conta de Maria/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recorrências" })).toBeInTheDocument();
  });

  it("an inner screen at 390 px shows the back to the screen above in the top bar", () => {
    setWidth(390);
    pathname = "/cards/c1/commitments";
    render(<App />);
    expect(screen.getByTestId("mobile-top-bar")).toHaveAttribute("data-compact", "true");
    expect(screen.getByRole("button", { name: /Cartões/ })).toBeInTheDocument();
  });
});
