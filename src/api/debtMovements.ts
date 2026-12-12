// api/debtMovements.ts
/**
 * E24 `GET /v1/debt-movements` (SPEC-backend.md §4C): as linhas "Abatimento de dívida" / "Empréstimo recebido" que
 * Transações intercala na lista. Vive aqui, e não em `debts.ts`, porque é de Transações (pacote U6).
 *
 * O dinheiro fica na forma do fio (`{amount, currency}`), como em `debts.ts`: a linha formata com a moeda da movimentação.
 */
import apiClient from './client';
import type { DebtMovement } from './debtsTypes';

export interface DebtMovementsQuery {
  /** Obrigatórios; intervalo de até 400 dias (senão 422 `DEBT_FIELD_INVALID{field:"date_end"}`). */
  dateStart: string;
  dateEnd: string;
  accountId?: string | null;
  debtId?: string | null;
  includeReversed?: boolean;
}

export interface DebtMovementsResponse {
  items: DebtMovement[];
}

/** Ordenado por `occurred_on` desc, `created_at` desc. Só envia `account_id`/`debt_id`/`include_reversed` quando pedidos. */
export const listDebtMovements = async (
  organizationId: string,
  { dateStart, dateEnd, accountId = null, debtId = null, includeReversed = false }: DebtMovementsQuery,
  options?: { signal?: AbortSignal },
): Promise<DebtMovementsResponse> => {
  const params: Record<string, unknown> = { organization_id: organizationId, date_start: dateStart, date_end: dateEnd };
  if (accountId) params.account_id = accountId;
  if (debtId) params.debt_id = debtId;
  if (includeReversed) params.include_reversed = true;
  const response = await apiClient.get<DebtMovementsResponse>('/debt-movements', {
    params,
    ...(options?.signal ? { signal: options.signal } : null),
  });
  return response.data;
};
