// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../api/budgets", () => ({ listBudgets: vi.fn() }));
vi.mock("../../../../api/goals", () => ({ listGoals: vi.fn() }));
vi.mock("../../../../api/transactions", () => ({ listTransactions: vi.fn() }));

import { listBudgets } from "../../../../api/budgets";
import { listGoals } from "../../../../api/goals";
import { listTransactions } from "../../../../api/transactions";
import { useFirstStepsLiveStatus } from "../useFirstStepsLiveStatus.js";
import { shouldShowFirstSteps } from "../firstStepsVisibility.js";

beforeEach(() => vi.clearAllMocks());

const base = { activeSegment: "dashboard", onboardingData: { orgNome: "x" }, dismissed: false };

describe("Primeiros passos: só aparece quando o dado dele já disse que deve", () => {
  it("antes da leitura chegar (loaded=false) não aparece, mesmo com tudo 'não feito' por padrão", () => {
    expect(shouldShowFirstSteps({ ...base, probe: { loaded: false, completedTx: false, completedBudget: false } })).toBe(false);
  });
  it("leitura chegou e falta passo: aparece", () => {
    expect(shouldShowFirstSteps({ ...base, probe: { loaded: true, completedTx: false, completedBudget: true } })).toBe(true);
  });
  it("leitura chegou e tudo feito: não aparece (nunca entra para sair)", () => {
    expect(shouldShowFirstSteps({ ...base, probe: { loaded: true, completedTx: true, completedBudget: true } })).toBe(false);
  });
  it("dispensado ou em outra tela: não aparece", () => {
    const probe = { loaded: true, completedTx: false, completedBudget: false };
    expect(shouldShowFirstSteps({ ...base, probe, dismissed: true })).toBe(false);
    expect(shouldShowFirstSteps({ ...base, probe, activeSegment: "transactions" })).toBe(false);
    expect(shouldShowFirstSteps({ ...base, probe, onboardingData: null })).toBe(false);
  });
});

describe("useFirstStepsLiveStatus", () => {
  it("nasce com loaded=false e só vira true com a resposta; falha não 'carrega'", async () => {
    let resolve;
    listTransactions.mockReturnValue(new Promise((r) => { resolve = r; }));
    listBudgets.mockResolvedValue({ budgets: [] });
    listGoals.mockResolvedValue([]);
    const { result } = renderHook(() => useFirstStepsLiveStatus({ organizationId: "o1", enabled: true, refreshToken: 0 }));
    expect(result.current.loaded).toBe(false);
    resolve({ pagination: { total: 0 } });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.completedTx).toBe(false);
  });
  it("leitura que falha continua sem 'loaded' (o bloco não aparece por palpite)", async () => {
    listTransactions.mockRejectedValue(new Error("x"));
    listBudgets.mockResolvedValue({ budgets: [] });
    listGoals.mockResolvedValue([]);
    const { result } = renderHook(() => useFirstStepsLiveStatus({ organizationId: "o2", enabled: true, refreshToken: 0 }));
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.loaded).toBe(false);
  });
});
