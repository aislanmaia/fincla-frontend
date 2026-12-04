// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * T161 / BUG-09: o estorno recém-criado sai do modal por `onRefundCreated` (com o `id` do servidor), para a tela do cartão avisar
 * "Estorno lançado" com Desfazer. Despesa comum não avisa. Mock só no limite HTTP (`apiClient`).
 */
vi.mock("../../../../api/client", async () => {
  const actual = await vi.importActual("../../../../api/client");
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

const MOCK_CATEGORY_OPTIONS = [{ value: "cat-1", label: "Alimentação" }];
const MOCK_CATEGORY_ROWS = [{ id: "cat-1", labelPt: "Alimentação", iconKey: null }];
vi.mock("../../tags/useCategoryTagsData.js", () => ({
  useCategoryTagsData: () => ({ isLoading: false, error: "", options: MOCK_CATEGORY_OPTIONS, categories: MOCK_CATEGORY_ROWS }),
}));
vi.mock("../../tags/useNovaTransacaoDetailTags.js", () => ({
  useNovaTransacaoDetailTags: () => ({
    findByLabel: () => null, ensureDetailTag: vi.fn(), labelForDetailId: () => "", detailTagRowsForCategory: [], error: "",
  }),
}));
vi.mock("../useNovaTransacaoFinancialImpact.js", () => ({
  useNovaTransacaoFinancialImpact: () => ({
    impactLive: false, preview: null, previewLoading: false, previewError: "", spendingLoading: false, spendingError: "",
    chartData: [], refLineDay: null, showProjLine: false, categoryProjectedEom: null, categoryProjectionMeta: null,
  }),
}));
vi.mock("../useNovaTransacaoPeriodSaldo.js", () => ({
  useNovaTransacaoPeriodSaldo: () => ({ periodBalance: null, loading: false, error: "", live: false }),
  projectedBalanceAfterTx: () => null,
  fmtSaldoLine: () => "",
  clearNovaTransacaoSummaryCache: vi.fn(),
}));

import apiClient from "../../../../api/client";
import { noteIdempotencySupport, resetIdempotencySupportObservation } from "../../../../api/idempotency";
import { NovaTransacaoModal } from "../NovaTransacaoModal.jsx";


beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 4, 8, 15, 42));
  apiClient.get.mockImplementation((url) => {
    if (url === "/balances") {
      return Promise.resolve({ data: { as_of: "2026-11-04T08:15:42", total: { amount: "0", currency: "BRL" }, consolidation: null,
        accounts: [{ account_id: "acc-a", name: "Conta A", include_in_total: true, balance: { amount: "0", currency: "BRL" } }] } });
    }
    return Promise.resolve({ data: [] });
  });
  apiClient.post.mockImplementation((url, body) => Promise.resolve({ data: { id: 4321, ...body }, headers: {} }));
});
afterEach(() => {
  cleanup();
  resetIdempotencySupportObservation();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const preConfig = (extra = {}) => ({
  tipo: "despesa", desc: "Padaria", cat: "Alimentação", categoryTagId: "cat-1", method: "pix", valorInicial: 12,
  tags: [], detailTagIds: [], detailTagDisplayById: {}, ...extra,
});

async function submit(user, review, confirm) {
  await user.click(await screen.findByRole("button", { name: review }));
  await user.click(await screen.findByRole("button", { name: confirm }));
  await waitFor(() => expect(apiClient.post.mock.calls.some(([url]) => url === "/transactions")).toBe(true));
}

describe("NovaTransacaoModal — onRefundCreated", () => {
  it("estorno criado: entrega a resposta do servidor (id) depois de avisar que salvou", async () => {
    const user = userEvent.setup();
    const onRefundCreated = vi.fn();
    const onTransactionSaved = vi.fn();
    render(<NovaTransacaoModal open onClose={vi.fn()} onTransactionSaved={onTransactionSaved} onRefundCreated={onRefundCreated} isMobile={false} organizationId="org-1" dataMode="live"
      preConfig={preConfig({ isEstorno: true, refundOfTransactionId: 906 })} />);
    await submit(user, /Revisar estorno/i, /Confirmar estorno/i);
    await waitFor(() => expect(onRefundCreated).toHaveBeenCalledTimes(1));
    expect(onRefundCreated.mock.calls[0][0]).toMatchObject({ id: 4321, type: "refund" });
    expect(onTransactionSaved).toHaveBeenCalledTimes(1);
  });

  it("despesa comum não chama onRefundCreated", async () => {
    const user = userEvent.setup();
    const onRefundCreated = vi.fn();
    const onTransactionSaved = vi.fn();
    render(<NovaTransacaoModal open onClose={vi.fn()} onTransactionSaved={onTransactionSaved} onRefundCreated={onRefundCreated} isMobile={false} organizationId="org-1" dataMode="live" preConfig={preConfig()} />);
    await submit(user, /Revisar despesa/i, /Confirmar despesa/i);
    await waitFor(() => expect(onTransactionSaved).toHaveBeenCalledTimes(1));
    expect(onRefundCreated).not.toHaveBeenCalled();
  });
});
