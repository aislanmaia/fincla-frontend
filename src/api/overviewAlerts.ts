// api/overviewAlerts.ts
//
// `GET /v1/overview/alerts` (fincla-api#581): os avisos de HOJE da Visão Geral, já ordenados
// do mais urgente para o menos. As regras moram no servidor; aqui só leitura, e só do que a
// frase do topo precisa (o aviso "orçamento ≥ 80%"). O card de avisos (#376) estende este módulo.
//
// O endpoint não tem parâmetro de período: sempre fala de hoje. Mande `today` como data LOCAL
// (o servidor pode já estar em "amanhã" à noite no Brasil) — nunca `toISOString()`.
import apiClient from './client';

/** Dinheiro canônico do contrato (`{ amount: "516.00", currency: "BRL" }`). */
export interface OverviewMoney {
  amount: string;
  currency: string;
}

export type OverviewAlertLevel = 'urgent' | 'attention' | 'on_track';

export type OverviewAlertType =
  | 'spending_above_income'
  | 'budget_exceeded'
  | 'budget_near_limit'
  | 'category_above_average'
  | 'no_income'
  | 'result_on_track'
  | 'categories_on_track';

export interface OverviewAlertCategory {
  tag_id: string;
  name: string;
  color: string | null;
}

export interface OverviewBudgetFigures {
  limit: OverviewMoney;
  spent: OverviewMoney;
  remaining: OverviewMoney;
  over_by: OverviewMoney | null;
  usage_percent: number;
  days_remaining: number;
  per_day: OverviewMoney | null;
  average: OverviewMoney | null;
}

export interface OverviewAlert {
  id: string;
  level: OverviewAlertLevel;
  type: OverviewAlertType;
  category: OverviewAlertCategory | null;
  /** Presente em `budget_exceeded` e `budget_near_limit`; os demais blocos do contrato ainda não são lidos. */
  budget: OverviewBudgetFigures | null;
}

export interface OverviewAlertsResponse {
  organization_id: string;
  /** "Hoje" (o `today` enviado): a data da etiqueta "hoje, DD/MM". */
  as_of_date: string;
  period_start: string;
  period_end: string;
  days_remaining: number;
  alerts: OverviewAlert[];
}

export const getOverviewAlerts = async (
  organizationId: string,
  today: string,
): Promise<OverviewAlertsResponse> => {
  const response = await apiClient.get<OverviewAlertsResponse>('/overview/alerts', {
    params: { organization_id: organizationId, today },
  });
  return response.data;
};

/** O aviso "orçamento ≥ 80%" que a frase do topo usa. */
export interface BudgetNearLimitAlert {
  categoryName: string;
  categoryTagId: string;
  usagePercent: number;
  daysRemaining: number;
}

/**
 * O primeiro `budget_near_limit`, na ordem que o servidor mandou (nunca reordenar).
 * `budget_exceeded` é outro tipo (nível Urgente) e não entra aqui. Sem aviso: `null`.
 */
export function pickBudgetNearLimit(
  response: Pick<OverviewAlertsResponse, 'alerts'> | null | undefined,
): BudgetNearLimitAlert | null {
  const alert = response?.alerts?.find(
    (a) => a.type === 'budget_near_limit' && a.category && a.budget,
  );
  if (!alert || !alert.category || !alert.budget) return null;
  return {
    categoryName: alert.category.name,
    categoryTagId: alert.category.tag_id,
    usagePercent: alert.budget.usage_percent,
    daysRemaining: alert.budget.days_remaining,
  };
}
