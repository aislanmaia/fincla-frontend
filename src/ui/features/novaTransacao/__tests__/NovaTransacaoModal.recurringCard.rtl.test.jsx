// @vitest-environment jsdom
/**
 * "Adicionar assinatura" na aba Compromissos abre `?fc_modal=new-recurring&fc_card=<public_id>`.
 * O controller hidrata `preConfig.cartaoId` com esse public_id; o modal de recorrência tem de abrir
 * no cartão (método cartão + cartão escolhido). Sem `fc_card`, segue como antes (débito, sem cartão).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const categoryTags = vi.hoisted(() => ({ isLoading: false, error: "", options: [], categories: [] }));
vi.mock("../../tags/useCategoryTagsData.js", () => ({ useCategoryTagsData: () => categoryTags }));
vi.mock("../../tags/useNovaTransacaoDetailTags.js", () => ({
  useNovaTransacaoDetailTags: () => ({ findByLabel: () => null, ensureDetailTag: vi.fn(), labelForDetailId: (id) => String(id), detailTagRowsForCategory: [], error: "" }),
}));
vi.mock("../useNovaTransacaoFinancialImpact.js", () => ({
  useNovaTransacaoFinancialImpact: () => ({ impactLive: false, preview: null, previewLoading: false, previewError: "", spendingLoading: false, spendingError: "", chartData: [], refLineDay: null, showProjLine: false, categoryProjectedEom: null, categoryProjectionMeta: null }),
}));
vi.mock("../useNovaTransacaoPeriodSaldo.js", () => ({
  useNovaTransacaoPeriodSaldo: () => ({ periodBalance: null, loading: false, error: "", live: false }),
  projectedBalanceAfterTx: () => null, fmtSaldoLine: () => "", clearNovaTransacaoSummaryCache: vi.fn(),
}));
const PUB = "11111111-1111-4111-8111-111111111111";
vi.mock("../../../../api/creditCards", () => ({
  listCreditCards: vi.fn().mockResolvedValue([
    { id: 5, public_id: "99999999-9999-4999-8999-999999999999", description: "Reserva", last4: "0001", brand: "visa", currency: "BRL", credit_limit: 1000, used_limit: 0 },
    { id: 7, public_id: "11111111-1111-4111-8111-111111111111", description: "Principal", last4: "4821", brand: "mastercard", currency: "BRL", credit_limit: 8000, used_limit: 0 },
  ]),
}));
vi.mock("../../../../api/balances", () => ({ getOrgBalances: vi.fn().mockResolvedValue({ accounts: [] }) }));

import { NovaTransacaoModal } from "../NovaTransacaoModal.jsx";

afterEach(cleanup);
const open = (preConfig) => render(<NovaTransacaoModal open onClose={vi.fn()} onTransactionSaved={vi.fn()} isMobile={false} organizationId="org-1" dataMode="live" novaRecorrencia preConfig={preConfig} />);

describe("modal de nova recorrência com fc_card", () => {
  it("com o cartão vindo da URL (public_id): método cartão e o cartão preenchido", async () => {
    open({ tipo: "despesa", method: "credito", cartaoId: PUB });
    await screen.findByText(/Principal/);
    // the card tiles are the only clickable boxes with the card name; the chosen one has a different border
    const tileOf = (name) => { let el = screen.getByText(new RegExp(name)); while (el && el.style.cursor !== "pointer") el = el.parentElement; return el; };
    const principal = tileOf("Principal");
    const reserva = tileOf("Reserva");
    const idle = "rgb(226, 229, 234)";
    expect(reserva.style.borderColor).toBe(idle);
    await waitFor(() => expect(principal.style.borderColor).not.toBe(idle));
  });

  it("sem fc_card: como hoje, sem cartão escolhido", async () => {
    open({ tipo: "despesa" });
    await waitFor(() => expect(document.body.textContent).toMatch(/Revisar recorrência/i));
    expect(document.body.textContent).not.toContain("4821");
  });
});
