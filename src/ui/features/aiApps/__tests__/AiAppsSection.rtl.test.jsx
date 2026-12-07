// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listConnectorGrants: vi.fn(),
  listRevokedConnectorGrants: vi.fn(),
  listConnectorApps: vi.fn(),
  setConnectorGrantPaused: vi.fn(),
  revokeConnectorGrant: vi.fn(),
  createPersonalKey: vi.fn(),
  setConnectorGrantWriteEnabled: vi.fn(),
  listConnectorWrites: vi.fn().mockResolvedValue({ items: [], next_cursor: null }),
  undoConnectorWrite: vi.fn(),
  undoAllConnectorWrites: vi.fn(),
}));
vi.mock("../../../../api/connector", () => api);

import { AiAppsSection } from "../AiAppsSection.jsx";
import { AI_APPS } from "../catalog.js";

const MCP = "https://api.fincla.com/mcp";
const grant = (over = {}) => ({
  id: "g1", kind: "oauth", app_name: "Claude", client_id: "c", key_prefix: null,
  organizations: [{ id: "o1", name: "Finanças pessoais" }], scopes: ["fincla.read"], status: "active",
  created_at: "2026-12-04T18:00:00", consented_at: "2026-12-04T18:00:00", last_used_at: null, paused_at: null, write_enabled: false, can_enable_write: false, ...over,
});
const reply = (items = [], allowed = false) => api.listConnectorGrants.mockResolvedValue({ items, personal_keys_allowed: allowed });
const mount = async (props = {}) => {
  const view = render(<AiAppsSection mcpUrl={MCP} organizationId="o1" {...props} />);
  await waitFor(() => expect(screen.queryByText("Carregando conexões…")).toBeNull());
  return view;
};
const tileIds = () => [...document.querySelectorAll("[data-testid^='app-tile-']")].map((n) => n.dataset.testid.replace("app-tile-", ""));

let writeText;
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.listConnectorWrites.mockResolvedValue({ items: [], next_cursor: null });
  api.listRevokedConnectorGrants.mockResolvedValue({ items: [], personal_keys_allowed: false });
  api.listConnectorApps.mockResolvedValue({ items: [] });
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(cleanup);

describe("grid", () => {
  it("lists connected apps first with a Conectado badge", async () => {
    reply([grant({ app_name: "Claude Code", id: "g2" })]);
    await mount();
    expect(tileIds()).toEqual(["claude-code", "claude", "chatgpt", "grok", "other"]);
    expect(within(screen.getByTestId("app-tile-claude-code")).getByText("Conectado")).toBeInTheDocument();
    expect(within(screen.getByTestId("app-tile-claude")).queryByText("Conectado")).toBeNull();
  });

  it("dims ChatGPT and Grok with 'Em breve' and opens no guide", async () => {
    reply();
    await mount();
    for (const id of ["chatgpt", "grok"]) {
      const tile = screen.getByTestId(`app-tile-${id}`);
      expect(tile).toBeDisabled();
      expect(within(tile).getByText("Em breve")).toBeInTheDocument();
      fireEvent.click(tile);
    }
    expect(screen.queryByRole("region", { name: /Como conectar/ })).toBeNull();
  });

  it("hides the personal key tile unless allowed", async () => {
    reply([], false);
    const first = await mount();
    expect(screen.queryByTestId("app-tile-personal-key")).toBeNull();
    first.unmount();
    reply([], true);
    await mount();
    expect(screen.getByTestId("app-tile-personal-key")).toBeInTheDocument();
  });
});

describe("guides (desktop)", () => {
  it("opens the Claude guide right below the tile row, with deep link, URL copy and manual steps", async () => {
    reply();
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-claude"));
    const guide = screen.getByRole("region", { name: "Como conectar o Claude" });
    const grid = screen.getByTestId("app-grid");
    const kids = [...grid.children];
    // 5 tiles fit in 2 rows of 4: the guide sits after the 4th tile (end of the first row).
    expect(kids.indexOf(guide)).toBe(4);
    expect(screen.getByTestId("app-tile-claude")).toHaveAttribute("aria-expanded", "true");
    const link = within(guide).getByRole("link", { name: /Adicionar no Claude/ });
    expect(link.getAttribute("href")).toBe(`https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Fincla&connectorUrl=${encodeURIComponent(MCP)}`);
    // Desktop: the address lives in the header (no duplicate line in the guide).
    expect(within(guide).queryByText(MCP)).toBeNull();
    expect(within(guide).getByText(/O botão não abriu\?/)).toBeInTheDocument();
    expect(within(guide).getByText(/Adicionar conector personalizado/)).toBeInTheDocument();
    expect(within(guide).getAllByText(/clique em/).length).toBeGreaterThan(0);
    expect(within(guide).getByText("Confirmar e adicionar")).toBeInTheDocument();
    expect(within(guide).getAllByText("Vincular").length).toBeGreaterThan(0);
    expect(within(guide).queryByText(/toque em/)).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar endereço do conector" })); });
    expect(writeText).toHaveBeenCalledWith(MCP);
    expect(screen.getByRole("button", { name: "Copiar endereço do conector" })).toHaveTextContent("Copiado");
  });

  it("toggles closed on a second click and via the close button", async () => {
    reply();
    await mount();
    const tile = screen.getByTestId("app-tile-claude");
    fireEvent.click(tile);
    fireEvent.click(tile);
    expect(screen.queryByRole("region", { name: /Como conectar/ })).toBeNull();
    fireEvent.click(tile);
    fireEvent.click(screen.getByRole("button", { name: "Fechar guia" }));
    expect(screen.queryByRole("region", { name: /Como conectar/ })).toBeNull();
  });

  it("Claude Code guide shows the command and copies it", async () => {
    reply();
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-claude-code"));
    const cmd = `claude mcp add --transport http fincla ${MCP}`;
    expect(screen.getByText(cmd)).toBeInTheDocument();
    expect(screen.getByText(cmd).style.fontFamily).toMatch(/Geist Mono/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar comando" })); });
    expect(writeText).toHaveBeenCalledWith(cmd);
    expect(screen.getByText("/mcp")).toBeInTheDocument();
  });

  it("generic guide states the MCP-with-login requirement", async () => {
    reply();
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-other"));
    const guide = screen.getByRole("region", { name: "Como conectar outro app" });
    expect(within(guide).getByText(/precisa suportar conectores MCP com login/)).toBeInTheDocument();
    expect(within(guide).getByText(MCP)).toBeInTheDocument();
  });

  it("an already connected app shows its connection in the guide", async () => {
    reply([grant({ last_used_at: "2026-12-05T09:12:00" })]);
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-claude"));
    const guide = screen.getByRole("region", { name: "Como conectar o Claude" });
    expect(within(guide).getByText("Já conectado")).toBeInTheDocument();
    expect(within(guide).getByText(/Finanças pessoais · Só ver/)).toBeInTheDocument();
  });
});

describe("guides (phone)", () => {
  it("opens the guide in a bottom sheet instead of inline, with 2 columns", async () => {
    reply();
    await mount({ isMobile: true });
    expect(screen.getByTestId("app-grid").style.gridTemplateColumns).toBe("repeat(2, minmax(0, 1fr))");
    fireEvent.click(screen.getByTestId("app-tile-claude"));
    const sheet = screen.getByRole("dialog", { name: "Como conectar o Claude" });
    expect(screen.queryByRole("region", { name: /Como conectar/ })).toBeNull();
    expect(within(sheet).getByRole("link", { name: /Adicionar no Claude/ })).toBeInTheDocument();
    expect(within(sheet).getAllByText(/toque em/i).length).toBeGreaterThan(0);
    expect(within(sheet).queryByText(/clique em/)).toBeNull();
    expect(within(sheet).getByText(MCP).style.fontFamily).toMatch(/Geist Mono/);
    await act(async () => { fireEvent.click(within(sheet).getByRole("button", { name: "Copiar endereço" })); });
    expect(writeText).toHaveBeenCalledWith(MCP);
  });
});

describe("personal key", () => {
  it("creates a key, shows it once, and forgets it after closing", async () => {
    reply([], true);
    api.createPersonalKey.mockResolvedValue({ grant_id: "g9", label: "Grok Bot", key: "fcl_pat_SECRET", key_prefix: "fcl_pat_Ab", scopes: ["fincla.read"], organization_ids: ["o1"], created_at: "x" });
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-personal-key"));
    expect(screen.getByRole("button", { name: "Gerar chave" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nome da chave"), { target: { value: "Grok Bot" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Gerar chave" })); });
    expect(api.createPersonalKey).toHaveBeenCalledWith({ label: "Grok Bot", organization_ids: ["o1"], scopes: ["fincla.read"] });
    expect(screen.getByText("fcl_pat_SECRET")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/só desta vez/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar chave" })); });
    expect(writeText).toHaveBeenCalledWith("fcl_pat_SECRET");
    // The list was refreshed in the background, the secret was not kept anywhere in it.
    expect(api.listConnectorGrants).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Fechar guia" }));
    fireEvent.click(screen.getByTestId("app-tile-personal-key"));
    expect(screen.queryByText("fcl_pat_SECRET")).toBeNull();
    expect(screen.getByLabelText("Nome da chave")).toHaveValue("");
  });

  it("shows the API error when creation fails", async () => {
    reply([], true);
    api.createPersonalKey.mockRejectedValue(new Error("boom"));
    await mount();
    fireEvent.click(screen.getByTestId("app-tile-personal-key"));
    fireEvent.change(screen.getByLabelText("Nome da chave"), { target: { value: "X" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Gerar chave" })); });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/fcl_pat_/)).toBeNull();
  });
});

describe("connections list", () => {
  it("renders the grants with org summary, permission, relative use and status", async () => {
    reply([grant({ last_used_at: new Date(2026, 0, 2, 9, 7).toISOString().replace("Z", "") }), grant({ id: "g2", app_name: "Cursor", status: "paused", organizations: [{ id: "o1", name: "A" }, { id: "o2", name: "B" }, { id: "o3", name: "C" }] })]);
    await mount();
    expect(screen.getByRole("heading", { name: "Conexões · 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["App", "Organizações", "Pode", "Último uso", "Ações"]);
    const row = screen.getByTestId("grant-g1");
    expect(within(row).getByText("Finanças pessoais")).toBeInTheDocument();
    expect(within(row).getByText("Só ver")).toBeInTheDocument();
    expect(within(row).getByText("02/01 09:07")).toBeInTheDocument();
    expect(within(row).getByText(/ativo/)).toBeInTheDocument();
    const paused = screen.getByTestId("grant-g2");
    expect(within(paused).getByText("3 organizações")).toBeInTheDocument();
    expect(within(paused).getByRole("button", { name: "Retomar" })).toBeInTheDocument();
    expect(screen.getByText(/Não conecte a robôs que outras pessoas usam/)).toBeInTheDocument();
  });

  it("pauses through PATCH and then offers Retomar, which calls PATCH again", async () => {
    reply([grant()]);
    api.setConnectorGrantPaused.mockResolvedValueOnce(grant({ status: "paused", paused_at: "2026-12-06T10:00:00" })).mockResolvedValueOnce(grant());
    await mount();
    await act(async () => { fireEvent.click(within(screen.getByTestId("grant-g1")).getByRole("button", { name: "Pausar" })); });
    expect(api.setConnectorGrantPaused).toHaveBeenLastCalledWith("g1", true);
    expect(await screen.findByRole("button", { name: "Retomar" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Claude pausado");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Retomar" })); });
    expect(api.setConnectorGrantPaused).toHaveBeenLastCalledWith("g1", false);
    expect(await screen.findByRole("button", { name: "Pausar" })).toBeInTheDocument();
  });

  it("revoke asks for confirmation, then DELETEs, removes the row and toasts", async () => {
    reply([grant()]);
    api.revokeConnectorGrant.mockImplementation(async () => { reply([]); });
    await mount();
    fireEvent.click(within(screen.getByTestId("grant-g1")).getByRole("button", { name: "Revogar" }));
    const dialog = screen.getByRole("dialog", { name: "Confirmar revogação" });
    expect(dialog).toHaveTextContent(/perde o acesso ao Fincla agora/);
    expect(api.revokeConnectorGrant).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Revogar acesso" })); });
    expect(api.revokeConnectorGrant).toHaveBeenCalledWith("g1");
    await waitFor(() => expect(screen.queryByTestId("grant-g1")).toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Acesso de Claude revogado.");
    expect(screen.getByText(/Nenhum app conectado ainda/)).toBeInTheDocument();
  });

  it("cancel keeps the connection and never calls DELETE; failure keeps the dialog with the error", async () => {
    reply([grant()]);
    api.revokeConnectorGrant.mockRejectedValue(new Error("x"));
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Revogar" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.revokeConnectorGrant).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Revogar" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Revogar acesso" })); });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("grant-g1")).toBeInTheDocument();
  });

  it("phone: a row opens a sheet with the actions", async () => {
    reply([grant()]);
    api.setConnectorGrantPaused.mockResolvedValue(grant({ status: "paused" }));
    await mount({ isMobile: true });
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByTestId("grant-g1"));
    const sheet = screen.getByRole("dialog", { name: "Claude" });
    await act(async () => { fireEvent.click(within(sheet).getByRole("button", { name: "Pausar" })); });
    expect(api.setConnectorGrantPaused).toHaveBeenCalledWith("g1", true);
  });
});

describe("write permission", () => {
  it("shows the switch only when consent exists; permission label follows the scope", async () => {
    reply([grant(), grant({ id: "g2", app_name: "Cursor", scopes: ["fincla.read", "fincla.write"], write_enabled: true, can_enable_write: true })]);
    await mount();
    expect(within(screen.getByTestId("grant-g1")).queryByRole("switch")).toBeNull();
    expect(within(screen.getByTestId("grant-g1")).getByText("Só ver")).toBeInTheDocument();
    const row = screen.getByTestId("grant-g2");
    expect(within(row).getByText("Ver e editar")).toBeInTheDocument();
    expect(within(row).getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("turning the switch off PATCHes write_enabled=false at once and toasts; turning on again works", async () => {
    reply([grant({ scopes: ["fincla.read", "fincla.write"], write_enabled: true, can_enable_write: true })]);
    api.setConnectorGrantWriteEnabled.mockResolvedValueOnce(grant({ scopes: ["fincla.read"], write_enabled: false, can_enable_write: true }))
      .mockResolvedValueOnce(grant({ scopes: ["fincla.read", "fincla.write"], write_enabled: true, can_enable_write: true }));
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole("switch")); });
    expect(api.setConnectorGrantWriteEnabled).toHaveBeenLastCalledWith("g1", false);
    expect(await screen.findByText("Só ver")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("agora só vê");
    await act(async () => { fireEvent.click(screen.getByRole("switch")); });
    expect(api.setConnectorGrantWriteEnabled).toHaveBeenLastCalledWith("g1", true);
    expect(await screen.findByText("Ver e editar")).toBeInTheDocument();
  });

  it("shows the help line about the external app approval", async () => {
    reply([]);
    await mount();
    expect(screen.getByText(/configurada no app externo \(no Claude: Configurações → Conectores → Fincla → permissões\)/)).toBeInTheDocument();
  });

  it("desktop: expands recent writes under the connection", async () => {
    reply([grant({ can_enable_write: true })]);
    api.listConnectorWrites.mockResolvedValue({ items: [{ call_id: 1, tool: "create_transaction", summary: "Criou despesa X", organization_id: "o1", created_at: "2026-12-06T13:00:00", undone_at: null, undoable: true }], next_cursor: null });
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Escritas recentes" }));
    expect(await screen.findByText("Criou despesa X")).toBeInTheDocument();
    expect(api.listConnectorWrites).toHaveBeenCalledWith("g1", { limit: 50 });
  });

  const revokedItem = (over = {}) => grant({ status: "revoked", revoked_at: "2026-12-06T15:00:00", undoable_writes: 3, ...over });

  it("hides the removed area when there are no revoked connections", async () => {
    reply([grant()]);
    await mount();
    expect(screen.queryByTestId("removed-connections")).toBeNull();
    expect(api.listRevokedConnectorGrants).toHaveBeenCalledTimes(1);
  });

  it("lists revoked connections on load, with the count to undo, and opens their writes", async () => {
    reply([]);
    api.listRevokedConnectorGrants.mockResolvedValue({ items: [revokedItem({ id: "r1", app_name: "Grok" }), revokedItem({ id: "r2", app_name: "Cursor", undoable_writes: 0 })], personal_keys_allowed: false });
    api.listConnectorWrites.mockResolvedValue({ items: [{ call_id: 7, tool: "create_goal", summary: "Criou meta Viagem", organization_id: "o1", created_at: "2026-12-06T13:00:00", undone_at: null, undoable: true }], next_cursor: null });
    await mount();
    const removed = screen.getByTestId("removed-connections");
    expect(within(removed).getByText(/Grok · acesso revogado · 3 alterações para desfazer/)).toBeInTheDocument();
    expect(within(removed).getByText(/Cursor · acesso revogado · Nada para desfazer/)).toBeInTheDocument();
    fireEvent.click(within(removed).getAllByRole("button", { name: "Ver o que este app alterou" })[0]);
    expect(await within(removed).findByText("Criou meta Viagem")).toBeInTheDocument();
    expect(api.listConnectorWrites).toHaveBeenCalledWith("r1", { limit: 50 });
    expect(within(removed).getByRole("button", { name: "Desfazer tudo desta conexão" })).toBeInTheDocument();
  });

  it("a connection with nothing to undo still opens its list", async () => {
    reply([]);
    api.listRevokedConnectorGrants.mockResolvedValue({ items: [revokedItem({ id: "r2", undoable_writes: 0 })], personal_keys_allowed: false });
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Ver o que este app alterou" }));
    expect(await screen.findByText("Este app ainda não alterou nada.")).toBeInTheDocument();
  });

  it("revoking reloads both lists and the new revoked connection shows up", async () => {
    reply([grant()]);
    api.revokeConnectorGrant.mockImplementation(async () => {
      reply([]);
      api.listRevokedConnectorGrants.mockResolvedValue({ items: [revokedItem({ id: "g1", app_name: "Claude", undoable_writes: 2 })], personal_keys_allowed: false });
    });
    await mount();
    expect(screen.queryByTestId("removed-connections")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Revogar" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Revogar acesso" })); });
    await waitFor(() => expect(screen.queryByTestId("grant-g1")).toBeNull());
    expect(api.listConnectorGrants).toHaveBeenCalledTimes(2);
    expect(api.listRevokedConnectorGrants).toHaveBeenCalledTimes(2);
    const removed = await screen.findByTestId("removed-connections");
    expect(within(removed).getByText(/Claude · acesso revogado · 2 alterações para desfazer/)).toBeInTheDocument();
  });

  it("a failing revoked list does not break the active list", async () => {
    reply([grant()]);
    api.listRevokedConnectorGrants.mockRejectedValue(new Error("x"));
    await mount();
    expect(screen.getByTestId("grant-g1")).toBeInTheDocument();
    expect(screen.queryByTestId("removed-connections")).toBeNull();
  });

  it("phone: the detail sheet carries the switch and the writes list", async () => {
    reply([grant({ scopes: ["fincla.read", "fincla.write"], write_enabled: true, can_enable_write: true })]);
    await mount({ isMobile: true });
    fireEvent.click(screen.getByTestId("grant-g1"));
    const sheet = screen.getByRole("dialog", { name: "Claude" });
    expect(within(sheet).getByRole("switch")).toBeInTheDocument();
    expect(await within(sheet).findByText("Escritas recentes")).toBeInTheDocument();
  });
});

describe("QA fixes", () => {
  it("portfolio-only connection says 'Carteira de clientes'; orgs + portfolio lists both", async () => {
    reply([grant({ organizations: [], portfolio_scope: true }), grant({ id: "g2", app_name: "Cursor", portfolio_scope: true })]);
    await mount();
    expect(within(screen.getByTestId("grant-g1")).getByText("Carteira de clientes")).toBeInTheDocument();
    expect(within(screen.getByTestId("grant-g2")).getByText("Finanças pessoais + carteira de clientes")).toBeInTheDocument();
    expect(screen.queryByText("Sem organização")).toBeNull();
  });

  it("'Escritas recentes' only for connections with write history; revoked ones always", async () => {
    reply([grant(), grant({ id: "g2", app_name: "Cursor", can_enable_write: true })]);
    api.listRevokedConnectorGrants.mockResolvedValue({ items: [grant({ id: "r1", status: "revoked", undoable_writes: 0 })], personal_keys_allowed: false });
    await mount();
    expect(within(screen.getByTestId("grant-g1")).queryByRole("button", { name: "Escritas recentes" })).toBeNull();
    expect(within(screen.getByTestId("grant-g2")).getByRole("button", { name: "Escritas recentes" })).toBeInTheDocument();
    expect(within(screen.getByTestId("removed-connections")).getByRole("button", { name: "Ver o que este app alterou" })).toBeInTheDocument();
  });

  it("same-name connections get 'conectado em dd/mm'; unique names do not", async () => {
    const at = new Date(2026, 11, 4, 12).toISOString().slice(0, 19);
    reply([grant({ consented_at: at }), grant({ id: "g2", consented_at: new Date(2026, 11, 5, 12).toISOString().slice(0, 19) }), grant({ id: "g3", app_name: "Cursor" })]);
    await mount();
    expect(within(screen.getByTestId("grant-g1")).getByText("conectado em 04/12")).toBeInTheDocument();
    expect(within(screen.getByTestId("grant-g2")).getByText("conectado em 05/12")).toBeInTheDocument();
    expect(within(screen.getByTestId("grant-g3")).queryByText(/conectado em/)).toBeNull();
  });

  it("undoing in a removed connection refreshes its counter", async () => {
    reply([]);
    const rev = (n) => ({ items: [grant({ id: "r1", status: "revoked", undoable_writes: n })], personal_keys_allowed: false });
    api.listRevokedConnectorGrants.mockResolvedValueOnce(rev(2)).mockResolvedValue(rev(1));
    api.listConnectorWrites.mockResolvedValue({ items: [{ call_id: 1, tool: "create_transaction", summary: "Criou X", organization_id: "o1", created_at: "2026-12-06T13:00:00", undone_at: null, undoable: true }], next_cursor: null });
    api.undoConnectorWrite.mockResolvedValue({ call_id: 1, undone: true });
    await mount();
    expect(screen.getByText(/2 alterações para desfazer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver o que este app alterou" }));
    const undoBtn = await screen.findByRole("button", { name: "Desfazer: Criou X" });
    await act(async () => { fireEvent.click(undoBtn); });
    expect(await screen.findByText(/1 alteração para desfazer/)).toBeInTheDocument();
  });
});

describe("order stability", () => {
  it("does not reorder tiles after revoking or while a guide is open; reorders once the guide closes", async () => {
    reply([grant({ app_name: "Claude Code", id: "g2" })]);
    api.revokeConnectorGrant.mockImplementation(async () => { reply([]); });
    await mount();
    expect(tileIds()[0]).toBe("claude-code");
    fireEvent.click(within(screen.getByTestId("grant-g2")).getByRole("button", { name: "Revogar" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Revogar acesso" })); });
    await waitFor(() => expect(screen.queryByTestId("grant-g2")).toBeNull());
    expect(tileIds()[0]).toBe("claude-code");
    expect(within(screen.getByTestId("app-tile-claude-code")).queryByText("Conectado")).toBeNull();
    fireEvent.click(screen.getByTestId("app-tile-claude"));
    expect(tileIds()[0]).toBe("claude-code");
    fireEvent.click(screen.getByTestId("app-tile-claude"));
    expect(tileIds()[0]).toBe("claude");
  });

  it("phone tile: Conectado replaces the hint and there is no extra badge row", async () => {
    reply([grant()]);
    await mount({ isMobile: true });
    const tile = screen.getByTestId("app-tile-claude");
    expect(tile.children).toHaveLength(2);
    expect(tile.children[1]).toHaveTextContent("Conectado");
    expect(within(tile).queryByText("Web, computador e celular")).toBeNull();
  });
});

describe("states", () => {
  it("shows the empty state", async () => {
    reply([]);
    await mount();
    expect(screen.getByRole("heading", { name: "Conexões · 0" })).toBeInTheDocument();
    expect(screen.getByText(/Nenhum app conectado ainda/)).toBeInTheDocument();
  });

  it("shows loading, then an error with retry that recovers", async () => {
    api.listConnectorGrants.mockRejectedValueOnce(new Error("down"));
    render(<AiAppsSection mcpUrl={MCP} organizationId="o1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando conexões…");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar as conexões");
    // The catalog still works while the list is down.
    expect(screen.getByTestId("app-tile-claude")).toBeInTheDocument();
    reply([grant()]);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" })); });
    expect(await screen.findByTestId("grant-g1")).toBeInTheDocument();
  });

  it("does not call the API when not live", async () => {
    render(<AiAppsSection mcpUrl={MCP} live={false} />);
    expect(api.listConnectorGrants).not.toHaveBeenCalled();
    expect(screen.getByText(/Nenhum app conectado ainda/)).toBeInTheDocument();
  });
});

describe("Ver todos os apps", () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ id: `app${i}`, name: `App ${i}`, hint: "x", glyph: "A", mode: "guide", aliases: [`app ${i}`] }));

  it("does not collapse below 9 apps", async () => {
    reply();
    await mount({ catalog: many(8) });
    expect(tileIds()).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /Ver todos/ })).toBeNull();
  });

  it("from 9 apps shows 2 rows (8 on desktop), then expands with search", async () => {
    reply();
    await mount({ catalog: many(10) });
    expect(tileIds()).toHaveLength(8);
    expect(screen.queryByRole("searchbox", { name: "Buscar app" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver todos os apps (10)" }));
    expect(tileIds()).toHaveLength(10);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar app" }), { target: { value: "App 9" } });
    expect(tileIds()).toEqual(["app9"]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar app" }), { target: { value: "zzz" } });
    expect(screen.getByText("Nenhum app encontrado.")).toBeInTheDocument();
  });

  it("phone shows 2 rows of 2 and connected apps still come first", async () => {
    reply([grant({ app_name: "App 9", id: "g9" })]);
    await mount({ catalog: many(10), isMobile: true });
    expect(tileIds()).toEqual(["app9", "app0", "app1", "app2"]);
  });

  it("uses the real catalog by default", () => {
    expect(AI_APPS.length).toBeLessThan(9);
  });
});
