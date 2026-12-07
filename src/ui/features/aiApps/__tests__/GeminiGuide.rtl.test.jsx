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
const GEMINI = { key: "gemini", name: "Gemini", client_id: null, open_url: "https://gemini.google.com/customize/connectors" };
const grant = (app_name) => ({
  id: `g-${app_name}`, kind: "oauth", app_name, scopes: ["fincla.read"], organizations: [{ id: "o1", name: "Casa" }],
  status: "active", last_used_at: null, created_at: "2026-12-07T05:14:46", consented_at: "2026-12-07T05:14:46",
});

let writeText;
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.listConnectorGrants.mockResolvedValue({ items: [], personal_keys_allowed: false });
  api.listRevokedConnectorGrants.mockResolvedValue({ items: [], personal_keys_allowed: false });
  api.listConnectorApps.mockResolvedValue({ items: [GEMINI] });
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(cleanup);

const mount = async (props = {}) => {
  render(<AiAppsSection mcpUrl={MCP} organizationId="o1" {...props} />);
  await waitFor(() => expect(screen.queryByText("Carregando conexões…")).toBeNull());
};

describe("Gemini tile", () => {
  it("shows only when the apps endpoint returns 'gemini', with the Gemini logo", async () => {
    await mount();
    const tile = await screen.findByTestId("app-tile-gemini");
    expect(tile.querySelector("img")?.getAttribute("src")).toMatch(/gemini/);
  });

  it("is hidden when the endpoint does not list it", async () => {
    api.listConnectorApps.mockResolvedValue({ items: [] });
    await mount();
    await act(async () => {});
    expect(screen.queryByTestId("app-tile-gemini")).toBeNull();
  });

  it("counts a connection named 'Google' (made before Fincla recognized Gemini) as Gemini", async () => {
    api.listConnectorGrants.mockResolvedValue({ items: [grant("Google")], personal_keys_allowed: false });
    await mount();
    expect(within(await screen.findByTestId("app-tile-gemini")).getByText("Conectado")).toBeInTheDocument();
  });
});

describe("Gemini guide", () => {
  const open = async (props) => {
    await mount(props);
    fireEvent.click(await screen.findByTestId("app-tile-gemini"));
  };

  it("desktop: intro, four steps, @Fincla tip and the privacy notice", async () => {
    await open();
    const guide = screen.getByRole("region", { name: "Como conectar o Gemini" });
    expect(within(guide).getByText(/O Gemini é o assistente de IA do Google/)).toBeInTheDocument();
    expect(within(guide).getByText("Copie o endereço do Fincla")).toBeInTheDocument();
    expect(within(guide).getByText("Abra os conectores do Gemini")).toBeInTheDocument();
    expect(within(guide).getByText(/em \+ Personalizado, cole o endereço e .* em Avançar/)).toBeInTheDocument();
    expect(within(guide).getByText(/Deixe em branco o ID do cliente e a chave/)).toBeInTheDocument();
    expect(within(guide).getByText(/@Fincla quanto gastei este mês\?/)).toBeInTheDocument();
    expect(within(guide).getByText(/política de privacidade do Gemini/)).toBeInTheDocument();
  });

  it("warns that custom apps are still rolling out outside the US", async () => {
    await open();
    expect(screen.getByText(/O Google ainda está liberando os apps personalizados aos poucos fora dos EUA/)).toBeInTheDocument();
  });

  it("copies the saved instruction that makes Gemini use Fincla without @", async () => {
    await open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar instrução" })); });
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^Minhas finanças pessoais .* estão no Fincla\. Para qualquer pergunta sobre o meu dinheiro, use o conector Fincla/));
    expect(screen.getByRole("button", { name: "Copiar instrução" })).toHaveTextContent("Copiada!");
  });

  it("links straight to Gemini's own instructions page", async () => {
    await open();
    expect(screen.getByRole("link", { name: /Abrir as instruções do Gemini/ })).toHaveAttribute("href", "https://gemini.google.com/personalization-settings");
    expect(screen.getByText(/Inteligência Personalizada → Instruções para o Gemini, (toque|clique) em \+ Adicionar/)).toBeInTheDocument();
  });

  it("tells how to recover when Gemini says it has no access", async () => {
    await open();
    expect(screen.getByText(/O Gemini diz que não tem acesso ao Fincla\? Desconectar e conectar de novo não basta/)).toBeInTheDocument();
  });

  it("copies the server address", async () => {
    await open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar endereço" })); });
    expect(writeText).toHaveBeenCalledWith(MCP);
  });

  it("'Abrir o Gemini' goes straight to the connectors page in a new tab", async () => {
    await open();
    const link = screen.getByRole("link", { name: "Abrir o Gemini ↗" });
    expect(link).toHaveAttribute("href", GEMINI.open_url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toMatch(/noopener/);
  });

  it("phone: opens in a sheet with 'Toque'", async () => {
    await open({ isMobile: true });
    const sheet = screen.getByRole("dialog", { name: "Como conectar o Gemini" });
    expect(within(sheet).getByText(/Toque em \+ Personalizado/)).toBeInTheDocument();
  });
});
