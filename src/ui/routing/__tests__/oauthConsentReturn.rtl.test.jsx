/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, useRouterState } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";

vi.mock("../../data/sessionAdapter.js", () => ({ isAuthenticated: vi.fn() }));

import { isAuthenticated } from "../../data/sessionAdapter.js";
import { finclaRootSearchSchema } from "../finclaRootSearchSchema.js";
import { requireSessionTokenBeforeLoad } from "../requireSessionTokenBeforeLoad.js";
import { useAuthRedirects } from "../useAuthRedirects.js";

const KEY = "fincla_post_login_return";
const URL_WITH_REQ = "/oauth/consent?req=abc_DEF-123";

function buildRouter(sessionRef) {
  const Root = () => {
    const { pathname, searchStr } = useRouterState({ select: (s) => ({ pathname: s.location.pathname, searchStr: s.location.searchStr ?? "" }) });
    const [session, setSession] = React.useState(sessionRef.current);
    sessionRef.set = setSession;
    useAuthRedirects({ session, pathname, searchStr, showOnboarding: false });
    return <Outlet />;
  };
  const root = createRootRoute({ validateSearch: zodValidator(finclaRootSearchSchema), component: Root });
  const index = createRoute({ getParentRoute: () => root, path: "/", component: () => <div>login</div> });
  const consent = createRoute({ getParentRoute: () => root, path: "/oauth/consent", beforeLoad: requireSessionTokenBeforeLoad, component: () => <div>consent-page</div> });
  const dash = createRoute({ getParentRoute: () => root, path: "dashboard", component: () => <div>dashboard</div> });
  return createRouter({ routeTree: root.addChildren([index, consent, dash]), history: createMemoryHistory({ initialEntries: [URL_WITH_REQ] }) });
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe("retorno pós-login de /oauth/consent", () => {
  it("deslogado vai ao login e, depois de entrar, volta à mesma URL com req", async () => {
    vi.mocked(isAuthenticated).mockReturnValue(false);
    const sessionRef = { current: { isBootstrapping: false, isAuthenticated: false, user: null } };
    const router = buildRouter(sessionRef);
    const { findByText } = render(<RouterProvider router={router} />);
    await findByText("login");
    expect(router.state.location.pathname).toBe("/");
    expect(sessionStorage.getItem(KEY)).toBe(URL_WITH_REQ);

    vi.mocked(isAuthenticated).mockReturnValue(true);
    await act(async () => {
      sessionRef.set({ isBootstrapping: false, isAuthenticated: true, user: { subscription: null } });
    });
    await findByText("consent-page");
    await waitFor(() => expect(router.state.location.pathname).toBe("/oauth/consent"));
    expect(router.state.location.search).toMatchObject({ req: "abc_DEF-123" });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});
