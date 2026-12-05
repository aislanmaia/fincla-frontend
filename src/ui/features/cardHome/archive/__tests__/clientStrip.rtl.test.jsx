// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { installHttp, ok } from "../../../cards/model/hooks/__tests__/httpDouble.js";
import { ClientViewContext } from "../../../clientView/clientViewContext.js";
import { ArchiveCardDialog } from "../ArchiveCardDialog.jsx";
import { ArchivedCardsPanel } from "../ArchivedCardsPanel.jsx";
import { DeleteCardDialog } from "../DeleteCardDialog.jsx";

/** R11: janelas que escrevem mostram a faixa do cliente (consultor dentro da conta dele), no computador e no celular. */
const CLIENT_VIEW = {
  isClientView: true, status: "ready", scopeKey: "org-camila", organizationId: "org-camila", organization: null, role: "consultant",
  clientOrganizationId: "org-camila", clientName: "Camila Rocha", clientFirstName: "Camila", origin: "portfolio", notice: null,
  dismissNotice() {}, enterClient() {}, leaveClient() {}, retry() {},
};
const CARD = { id: 5, description: "Travel", brand: "Visa", last4: "1093", currency: "BRL", color: "#7C3AED", archived_at: "2026-11-28T15:00:00Z" };
const counts = vi.fn(async () => ({ invoices_count: 1, purchases_count: 2 }));
const surfaces = {
  arquivar: (m) => <ArchiveCardDialog card={CARD} loadCounts={counts} isMobile={m} onConfirm={async () => ({ ok: true })} onClose={() => {}} />,
  excluir: (m) => <DeleteCardDialog card={CARD} loadCounts={counts} isMobile={m} onConfirm={async () => ({ ok: true })} onArchiveInstead={() => {}} onClose={() => {}} />,
  arquivados: (m) => <ArchivedCardsPanel organizationId="org-camila" cards={[CARD]} today="2026-12-02" isMobile={m} onUnarchive={async () => ({ ok: true })} onOpenCard={() => {}} onClose={() => {}} />,
};
let http;
afterEach(() => { cleanup(); http?.uninstall(); });

describe.each([["computador", false], ["celular", true]])("faixa do cliente (R11), %s", (_l, mobile) => {
  it.each(Object.keys(surfaces))("%s mostra a faixa do cliente", async (name) => {
    http = installHttp([{ match: /\/invoices\/current$/, reply: () => ok(null) }, { match: /history$/, reply: () => ok({ monthly_data: [] }) }]);
    render(<ClientViewContext.Provider value={CLIENT_VIEW}>{surfaces[name](mobile)}</ClientViewContext.Provider>);
    expect(await screen.findByTestId("client-account-strip")).toHaveTextContent(/Camila/);
  });
});
