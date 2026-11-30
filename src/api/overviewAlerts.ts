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
  /** Quantos lançamentos compõem `spent` (mesma regra do gasto do orçamento). */
  transaction_count?: number;
  /** `month_result.result + over_by`; só em `budget_exceeded` na moeda base. `null` = não se sabe. */
  result_without_overage?: OverviewMoney | null;
}

/** "Mês a mês": o total de um mês da comparação (`month` = "2026-08"), líquido de estornos. */
export interface OverviewBaselineMonthTotal {
  month: string;
  total: OverviewMoney;
}

/** "Onde subiu": uma subcategoria que subiu. `increase` = `spent` − `average` (> 0). */
export interface OverviewTopDetail {
  tag_id: string;
  name: string;
  spent: OverviewMoney;
  average: OverviewMoney;
  increase: OverviewMoney;
}

export interface OverviewTrendFigures {
  spent: OverviewMoney;
  average: OverviewMoney;
  increase_percent: number;
  baseline_months: string[];
  /** Mesma ordem de `baseline_months` (do mais antigo ao mais recente). */
  baseline_totals?: OverviewBaselineMonthTotal[];
  /** Até 3; `[]` quando nenhuma subcategoria subiu (a seção some). */
  top_details?: OverviewTopDetail[];
}

export interface OverviewIncomeFigures {
  declared_monthly_income: OverviewMoney;
  spent: OverviewMoney;
  over_by: OverviewMoney;
}

export interface OverviewResultFigures {
  income: OverviewMoney;
  expenses: OverviewMoney;
  result: OverviewMoney;
}

export interface OverviewOnTrackCategory {
  category: OverviewAlertCategory;
  spent: OverviewMoney;
  average: OverviewMoney;
}

export interface OverviewAlertTransaction {
  id: number;
  description: string;
  /** ISO local sem fuso ("2026-11-14T21:00:00"): só a data importa. */
  date: string;
  amount: OverviewMoney;
}

export interface OverviewAlert {
  id: string;
  level: OverviewAlertLevel;
  type: OverviewAlertType;
  category: OverviewAlertCategory | null;
  /** Presente em `budget_exceeded` e `budget_near_limit`. */
  budget: OverviewBudgetFigures | null;
  trend?: OverviewTrendFigures | null;
  income?: OverviewIncomeFigures | null;
  result?: OverviewResultFigures | null;
  on_track_categories?: OverviewOnTrackCategory[];
  on_track_baseline_months?: string[];
  largest_transactions?: OverviewAlertTransaction[];
}

export interface OverviewAlertsResponse {
  organization_id: string;
  /** "Hoje" (o `today` enviado): a data da etiqueta "hoje, DD/MM". */
  as_of_date: string;
  period_start: string;
  period_end: string;
  /** Dias que restam no mês SEM contar hoje (hoje 20/11 → 10; último dia do mês → 0). */
  days_remaining: number;
  alerts: OverviewAlert[];
  counts?: { urgent: number; attention: number; on_track: number };
  /** `null` = não há orçamentos. */
  highest_budget_usage_percent?: number | null;
  /**
   * Resultado do mês até hoje na moeda base, CONVERTIDO (o recibo está em `consolidation`); `null` quando falta
   * cotação (aí `month_result_by_currency` responde) ou não se sabe.
   */
  month_result?: OverviewResultFigures | null;
  /** O resultado de cada moeda, SEM conversão (uma entrada por moeda; `[]` com uma moeda só). Opcional. */
  month_result_by_currency?: OverviewResultFigures[];
  /**
   * O recibo da conversão que produziu `month_result` e os avisos de dinheiro (`result_on_track`,
   * `spending_above_income`, efeito do excedente): taxa e data. `null`/`rates: []` = nada convertido. Opcional.
   */
  consolidation?: OverviewConsolidation | null;
}

export interface OverviewConsolidation {
  target_currency: string;
  rates: { base: string; quote: string; rate: string; quoted_on: string }[];
  unavailable: string | null;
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
