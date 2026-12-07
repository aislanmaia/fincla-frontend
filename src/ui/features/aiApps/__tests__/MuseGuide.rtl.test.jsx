// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listConnectorGrants: vi.fn(),
  listRevokedConnectorGrants: vi.fn(),
  listConnectorApps: vi.fn(),
  setConnectorGrantPaused: vi.fn(),
  setConnectorGrantWriteEnabled: vi.fn(),
  revokeConnectorGrant: vi.fn(),
  createPersonalKey: vi.fn(),
  listConnectorWrites: vi.fn(),
  undoConnectorWrite: vi.fn(),
  undoAllConnectorWrites: vi.fn(),
}));
vi.mock("../../../../api/connector", () => api);

import { AiAppsSection } from "../AiAppsSection.jsx";

const MCP = "https://api.fincla.com/mcp";
const MUSE = { key: "muse", name: "Muse", client_id: "fcl_client_ObRn78KSFHQA4ngqrTbY8TSQ", open_url: "https://muse.ai" };
const MESSAGE = "Quero conectar o Fincla, o app onde eu registro e organizo meus gastos (ele não se conecta a bancos). Use o servidor MCP oficial: https://api.fincla.com/mcp, com login OAuth 2.0 e PKCE. Quando pedir o ID do cliente, vou colar o do Fincla. Pode criar o conector?";

let writeText;
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.listConnectorGrants.mockResolvedValue({ items: [], personal_keys_allowed: false });
  api.listRevokedConnectorGrants.mockResolvedValue({ items: [], personal_keys_allowed: false });
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(cleanup);

const mount = async (props = {}) => {
  render(<AiAppsSection mcpUrl={MCP} organizationId="o1" {...props} />);
  await waitFor(() => expect(screen.queryByText("Carregando conexões…")).toBeNull());
};

describe("Muse tile", () => {
  it("shows only when the apps endpoint returns 'muse'", async () => {
    api.listConnectorApps.mockResolvedValue({ items: [MUSE] });
    await mount();
    expect(await screen.findByTestId("app-tile-muse")).toBeInTheDocument();
  });

  it("is hidden when the list has no muse, is empty, or the call fails", async () => {
    for (const impl of [() => Promise.resolve({ items: [{ ...MUSE, key: "other" }] }), () => Promise.resolve({ items: [] }), () => Promise.reject(new Error("down"))]) {
      api.listConnectorApps.mockReset();
      api.listConnectorApps.mockImplementation(impl);
      const view = render(<AiAppsSection mcpUrl={MCP} organizationId="o1" />);
      await waitFor(() => expect(api.listConnectorApps).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByText("Carregando conexões…")).toBeNull());
      await act(async () => {});
      expect(screen.queryByTestId("app-tile-muse")).toBeNull();
      view.unmount();
    }
  });
});

describe("Muse guide", () => {
  const open = async (props) => {
    api.listConnectorApps.mockResolvedValue({ items: [MUSE] });
    await mount(props);
    fireEvent.click(await screen.findByTestId("app-tile-muse"));
  };

  it("desktop: title, intro, four steps and the notice", async () => {
    await open();
    const guide = screen.getByRole("region", { name: "Como conectar o Muse" });
    expect(within(guide).getByText(/O Muse é o assistente de IA da Meta/)).toBeInTheDocument();
    expect(within(guide).getByText("Copie a mensagem de conexão")).toBeInTheDocument();
    expect(within(guide).getByText("Abra o Muse e cole no chat")).toBeInTheDocument();
    expect(within(guide).getByText(/em Conectar e cole o ID do cliente/)).toBeInTheDocument();
    expect(within(guide).getByText(/Entre no Fincla e .* em Permitir/)).toBeInTheDocument();
    expect(within(guide).getByText("Pronto. Pergunte ao Muse: Quanto gastei este mês?")).toBeInTheDocument();
    expect(within(guide).getByText(/A Meta pode usar o que o Muse lê para melhorar a IA dela\. Conecte só se estiver de acordo\./)).toBeInTheDocument();
  });

  it("copies the exact message with feedback", async () => {
    await open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar mensagem" })); });
    expect(writeText).toHaveBeenCalledWith(MESSAGE);
    expect(screen.getByRole("button", { name: "Copiar mensagem" })).toHaveTextContent("Copiada!");
  });

  it("copies the client id (mono) with feedback", async () => {
    await open();
    expect(screen.getByText(MUSE.client_id).style.fontFamily).toMatch(/Geist Mono/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar ID" })); });
    expect(writeText).toHaveBeenCalledWith(MUSE.client_id);
    expect(screen.getByRole("button", { name: "Copiar ID" })).toHaveTextContent("Copiado!");
  });

  it("'Abrir o Muse' uses open_url in a new tab", async () => {
    await open();
    const link = screen.getByRole("link", { name: "Abrir o Muse ↗" });
    expect(link).toHaveAttribute("href", "https://muse.ai");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toMatch(/noopener/);
  });

  it("phone: opens in a sheet with 'toque'", async () => {
    await open({ isMobile: true });
    const sheet = screen.getByRole("dialog", { name: "Como conectar o Muse" });
    expect(within(sheet).getByText(/Toque em Conectar e cole o ID do cliente/)).toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: "Abrir o Muse ↗" })).toBeInTheDocument();
  });
});
