// api/budgets.ts
//
// Orçamento, gasto e restante chegam na forma canônica (fincla-api#132).
// `unwrapMoney` desembrulha em qualquer profundidade — enumerar campo a campo é
// onde se esquece um, e um esquecido vira "R$ NaN" na tela.
import apiClient from './client';
import { toCurrency, unwrapMoney } from './money';
import type {
  Budget,
  CreateBudgetRequest,
  UpdateBudgetRequest,
  BudgetListResponse,
  PreviewTransactionRequest,
  PreviewTransactionResponse,
} from './types';

export const BUDGETS_CHANGED_EVENT = 'fincla:budgets-changed';
export const notifyBudgetsChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BUDGETS_CHANGED_EVENT));
};

/**
 * Cria um novo orçamento para uma tag/categoria
 */
export const createBudget = async (
  organizationId: string,
  data: CreateBudgetRequest
): Promise<Budget> => {
  const response = await apiClient.post<Budget>('/budgets', data, {
    params: { organization_id: organizationId },
  });
  notifyBudgetsChanged();
  return unwrapMoney(response.data);
};

/**
 * Lista todos os orçamentos da organização com resumo consolidado
 */
export const listBudgets = async (
  organizationId: string,
  periodType?: string,
  isActive?: boolean,
  /** Data LOCAL de hoje (YYYY-MM-DD): o mês de referência do limite efetivo e do gasto. */
  today?: string
): Promise<BudgetListResponse> => {
  const response = await apiClient.get<BudgetListResponse>('/budgets', {
    params: {
      organization_id: organizationId,
      ...(periodType !== undefined && periodType !== '' ? { period_type: periodType } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
      ...(today ? { today } : {}),
    },
  });
  const unwrapped = unwrapMoney(response.data);
  return {
    ...unwrapped,
    budgets: unwrapped.budgets.map((budget, index) => ({
      ...budget,
      currency: toCurrency(response.data.budgets[index]?.amount),
    })),
  };
};

/**
 * Obtém detalhes de um orçamento específico
 */
export const getBudget = async (
  budgetId: string,
  organizationId: string
): Promise<Budget> => {
  const response = await apiClient.get<Budget>(`/budgets/${budgetId}`, {
    params: { organization_id: organizationId },
  });
  return unwrapMoney(response.data);
};

/**
 * Atualiza campos de um orçamento (partial update)
 */
export const updateBudget = async (
  budgetId: string,
  organizationId: string,
  data: UpdateBudgetRequest,
  /** Data LOCAL de hoje (YYYY-MM-DD): define o "mês corrente" de quem chama (limite "daqui em diante"). */
  today?: string
): Promise<Budget> => {
  const response = await apiClient.patch<Budget>(
    `/budgets/${budgetId}`,
    data,
    { params: { organization_id: organizationId, ...(today ? { today } : {}) } }
  );
  notifyBudgetsChanged();
  return unwrapMoney(response.data);
};

/**
 * Limite só de UM mês (`month` = "YYYY-MM"); o limite normal e os outros meses não mudam.
 * Chamar de novo para o mesmo mês substitui o valor (fincla-api#582).
 */
export const setBudgetMonthLimit = async (
  budgetId: string,
  organizationId: string,
  month: string,
  amount: number
): Promise<Budget> => {
  const response = await apiClient.put<Budget>(
    `/budgets/${budgetId}/month-limits/${month}`,
    { amount },
    { params: { organization_id: organizationId } }
  );
  notifyBudgetsChanged();
  return unwrapMoney(response.data);
};

/** Volta ao limite normal naquele mês (`month` = "YYYY-MM"): apaga o ajuste. 404 se não havia. */
export const deleteBudgetMonthLimit = async (
  budgetId: string,
  organizationId: string,
  month: string
): Promise<void> => {
  await apiClient.delete(`/budgets/${budgetId}/month-limits/${month}`, {
    params: { organization_id: organizationId },
  });
  notifyBudgetsChanged();
};

/**
 * Remove um orçamento
 */
export const deleteBudget = async (
  budgetId: string,
  organizationId: string
): Promise<void> => {
  await apiClient.delete(`/budgets/${budgetId}`, {
    params: { organization_id: organizationId },
  });
  notifyBudgetsChanged();
};

/**
 * Preview de impacto em orçamentos (transação ainda não persistida).
 * Usar com debounce no modal Nova transação.
 */
export const previewTransactionImpact = async (
  body: PreviewTransactionRequest
): Promise<PreviewTransactionResponse> => {
  const response = await apiClient.post<PreviewTransactionResponse>(
    '/budgets/preview-transaction',
    body
  );
  // A moeda em que os valores vieram (a base da organização, #315) — o desembrulho
  // a apaga, e sem ela a tela não sabe em que moeda escrever o impacto.
  const raw = response.data as unknown as {
    category?: Record<string, unknown>;
    budgets_summary?: Record<string, unknown>;
    draft_amount?: unknown;
  };
  const currency =
    toCurrency(raw?.category?.spent_after) ??
    toCurrency(raw?.category?.spent_before) ??
    toCurrency(raw?.budgets_summary?.total_spent_after) ??
    null;
  // E a moeda do RASCUNHO (fincla-api#503): o desembrulho a apagaria também, e é ela
  // que diz se o valor digitado entrou no consumo ou ficou fora por ser outra moeda.
  const draft_currency = toCurrency(raw?.draft_amount) ?? null;
  return { ...unwrapMoney(response.data), currency, draft_currency };
};
