import { describe, expect, it } from "vitest";

import { AI_APPS, buildMcpUrl, buildTiles, claudeDeepLink, guideInsertAfter, orgSummary, formatLastUse, visibleCount } from "../catalog.js";

const grant = (over = {}) => ({ id: "g", kind: "oauth", app_name: "Claude", organizations: [], scopes: ["fincla.read"], status: "active", last_used_at: null, ...over });

import { permissionLabel } from "../catalog.js";

describe("permissionLabel", () => {
  it("reads scopes", () => {
    expect(permissionLabel(["fincla.read"])).toBe("Só ver");
    expect(permissionLabel(["fincla.read", "fincla.write"])).toBe("Ver e editar");
  });
});

describe("catalog", () => {
  it("derives the MCP url from the API origin", () => {
    expect(buildMcpUrl("https://api.fincla.com")).toBe("https://api.fincla.com/mcp");
    expect(buildMcpUrl("http://localhost:5000/v1/")).toBe("http://localhost:5000/mcp");
    expect(buildMcpUrl("")).toBe("http://localhost:5000/mcp");
  });

  it("encodes the url in the Claude deep link", () => {
    expect(claudeDeepLink("https://api.fincla.com/mcp")).toBe("https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Fincla&connectorUrl=https%3A%2F%2Fapi.fincla.com%2Fmcp");
  });

  it("puts connected apps first and keeps catalog order inside each group", () => {
    const tiles = buildTiles([grant({ app_name: "Claude Code" })], false);
    expect(tiles.map((t) => t.app.id)).toEqual(["claude-code", "claude", "chatgpt", "grok", "other"]);
    expect(tiles[0].connected).toBe(true);
  });

  it("hides the personal key unless allowed, and marks it connected with a key grant", () => {
    expect(buildTiles([], false).some((t) => t.app.id === "personal-key")).toBe(false);
    const tiles = buildTiles([grant({ kind: "personal_key", app_name: "Bot" })], true);
    expect(tiles[0].app.id).toBe("personal-key");
  });

  it("sends unknown OAuth apps to 'Outro app' and never marks dimmed apps connected", () => {
    const tiles = buildTiles([grant({ app_name: "ChatGPT" }), grant({ id: "h", app_name: "Cursor" })], false);
    const by = Object.fromEntries(tiles.map((t) => [t.app.id, t]));
    expect(by.chatgpt.connected).toBe(false);
    expect(by.other.grants.map((g) => g.app_name).sort()).toEqual(["ChatGPT", "Cursor"]);
  });

  it("collapses to two rows only from 9 apps", () => {
    expect(visibleCount(8, false, false)).toBe(8);
    expect(visibleCount(9, false, false)).toBe(8);
    expect(visibleCount(9, true, false)).toBe(4);
    expect(visibleCount(12, false, true)).toBe(12);
  });

  it("inserts the guide after the last tile of the selected row", () => {
    expect(guideInsertAfter(0, 6, 4)).toBe(3);
    expect(guideInsertAfter(5, 6, 4)).toBe(5);
    expect(guideInsertAfter(2, 6, 2)).toBe(3);
    expect(guideInsertAfter(-1, 6, 4)).toBe(-1);
  });

  it("formats last use as Hoje / Ontem / dd/mm in local time, and org summaries", () => {
    const now = new Date(2026, 11, 6, 15, 0);
    const utc = (y, m, d, h, mi) => new Date(y, m, d, h, mi).toISOString().slice(0, 19); // API: UTC sem fuso
    expect(formatLastUse(null, now)).toBe("nunca usado");
    expect(formatLastUse(utc(2026, 11, 6, 14, 32), now)).toBe("Hoje 14:32");
    expect(formatLastUse(utc(2026, 11, 5, 21, 5), now)).toBe("Ontem 21:05");
    expect(formatLastUse(utc(2026, 10, 2, 9, 7), now)).toBe("02/11 09:07");
    expect(orgSummary([])).toBe("Sem organização");
    expect(orgSummary([{ name: "Casa" }])).toBe("Casa");
    expect(orgSummary([{ name: "A" }, { name: "B" }, { name: "C" }])).toBe("3 organizações");
  });

  it("catalog has the expected first release apps", () => {
    expect(AI_APPS.filter((a) => a.mode === "soon").map((a) => a.id)).toEqual(["chatgpt", "grok"]);
  });
});
