// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { finclaRootSearchSchema } from "../finclaRootSearchSchema.js";
import { useUrlPanel } from "../useUrlPanel.js";

let api;
function Page() {
  api = useUrlPanel();
  return <div data-testid="panel">{api.value ?? "none"}</div>;
}

async function setup(initial = "/") {
  const root = createRootRoute({ validateSearch: (raw) => finclaRootSearchSchema.parse(raw ?? {}) });
  const index = createRoute({ getParentRoute: () => root, path: "/", component: Page });
  const other = createRoute({ getParentRoute: () => root, path: "/other", component: () => <div data-testid="other">other</div> });
  const history = createMemoryHistory({ initialEntries: [initial] });
  const router = createRouter({ routeTree: root.addChildren([index, other]), history });
  await router.load();
  render(<RouterProvider router={router} />);
  await act(async () => { await router.load(); });
  const wait = (fn) => act(async () => { fn(); await new Promise((r) => setTimeout(r, 0)); await router.load(); });
  return { router, history, wait };
}
const shown = () => screen.getByTestId("panel").textContent;
afterEach(cleanup);

describe("useUrlPanel", () => {
  it("abrir empurra um passo e fechar volta esse passo (um voltar só)", async () => {
    const { router, history, wait } = await setup("/?fc_card=");
    const start = history.length;
    await wait(() => api.open("limit"));
    expect(shown()).toBe("limit");
    expect(history.length).toBe(start + 1);
    await wait(() => api.close());
    expect(shown()).toBe("none");
    expect(router.state.location.search.panel).toBeUndefined();
  });

  it("o voltar do aparelho fecha a janela; trocar de janela não empilha e o fechar continua sendo um voltar só", async () => {
    const { history, wait } = await setup("/");
    await wait(() => api.open("settings"));
    const len = history.length;
    await wait(() => api.open("edit"));
    expect(shown()).toBe("edit");
    expect(history.length).toBe(len);
    await wait(() => api.close());
    expect(shown()).toBe("none");
    await wait(() => api.open("settings"));
    await wait(() => history.back());
    expect(shown()).toBe("none");
  });

  it("aberta por link colado: fechar troca o passo (replace) sem sair da página", async () => {
    const { history, wait } = await setup("/?panel=showcase");
    expect(shown()).toBe("showcase");
    const len = history.length;
    await wait(() => api.close());
    expect(shown()).toBe("none");
    expect(history.length).toBe(len);
  });

  it("valor desconhecido na URL abre a tela sem janela", async () => {
    await setup("/?panel=banana");
    expect(shown()).toBe("none");
  });

  it("ir a outra tela e voltar reabre a janela; voltar de novo a fecha", async () => {
    const { router, wait } = await setup("/");
    await wait(() => api.open("limit"));
    await wait(() => { router.navigate({ to: "/other" }); });
    expect(screen.queryByTestId("other")).toBeTruthy();
    await wait(() => router.history.back());
    expect(shown()).toBe("limit");
    await wait(() => api.close());
    expect(shown()).toBe("none");
    expect(screen.queryByTestId("other")).toBeNull();
  });

  it("janela aberta de dentro de outra (replace: false) empilha: fechar a de cima reabre a de baixo", async () => {
    const { wait } = await setup("/");
    await wait(() => api.open("limit"));
    await wait(() => api.open("edit-limit", { replace: false }));
    expect(shown()).toBe("edit-limit");
    await wait(() => api.close());
    expect(shown()).toBe("limit");
    await wait(() => api.close());
    expect(shown()).toBe("none");
  });

  it("clear sempre troca o passo, sem voltar", async () => {
    const { history, wait } = await setup("/");
    await wait(() => api.open("pace"));
    const len = history.length;
    await wait(() => api.clear());
    expect(shown()).toBe("none");
    expect(history.length).toBe(len);
  });
});
