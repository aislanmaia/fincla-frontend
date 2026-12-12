// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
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
beforeEach(() => { pathname = "/debts"; setWidth(1024); });
afterEach(() => { cleanup(); });

/** A região que rola o conteúdo: o `App` a leva ao topo quando a tela muda, não quando só a janela por cima muda. */
describe("<App> rolagem da região principal", () => {
  const setup = () => {
    const view = render(<App />);
    const main = document.querySelector("[data-fincla-main-scroll]");
    const scrollTo = vi.fn();
    main.scrollTo = scrollTo;
    const go = (to) => { pathname = to; view.rerender(<App />); };
    return { go, scrollTo };
  };

  it("/debts -> /debts/new/quick -> /debts preserva a posição (a lista fica montada atrás da janela)", () => {
    const { go, scrollTo } = setup();
    go("/debts/new/quick");
    go("/debts/new/complete");
    go("/debts");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("trocar de tela volta ao topo", () => {
    const { go, scrollTo } = setup();
    go("/debts/new/quick");
    expect(scrollTo).not.toHaveBeenCalled();
    go("/dashboard");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockClear();
    go("/debts");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
