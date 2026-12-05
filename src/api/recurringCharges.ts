// api/recurringCharges.ts: cobranças recorrentes do cartão (BE-1/BE-2).
//
// Não passa por `unwrapMoney`: ele colapsa `{amount, currency}` num número e a moeda se perde, e aqui a moeda É parte da
// resposta (cada valor chega `{amount, currency}` e as regras do cartão leem assim; nenhum total soma moedas).
// Contrato: `__fixtures__/recurring_charges.example.json` (cópia de `fincla-api/docs/contracts/`).
import apiClient from './client';

export interface RecurringMoney { amount: string; currency: string }
export interface RecurringInvoiceRef { year: number; month: number }

export interface RecurringChargeItem {
  key: string;
  series_id: string | null;
  name: string;
  category: { id: string; name: string; color: string } | null;
  cadence: 'monthly' | 'annual';
  current_amount: RecurringMoney;
  previous_amount: RecurringMoney | null;
  changed_in_invoice: RecurringInvoiceRef | null;
  yearly_amount: RecurringMoney;
  next_charge: { date: string; invoice: RecurringInvoiceRef } | null;
  is_low_usage: boolean;
  first_charge_date: string;
  history: { invoice: RecurringInvoiceRef; date: string; amount: RecurringMoney; transaction_id: number }[];
}

export interface RecurringChargeAlert {
  id: string;
  type: 'price_increase' | 'new' | 'renews_soon' | 'low_usage' | 'stopped';
  item_key: string;
  name: string;
  amount: RecurringMoney;
  previous_amount: RecurringMoney | null;
  yearly_impact: RecurringMoney | null;
  due_in_days: number | null;
  invoices: RecurringInvoiceRef[];
  item: RecurringChargeItem | null;
}

export interface RecurringChargesResponse {
  card_id: number;
  monthly_total: RecurringMoney;
  yearly_total: RecurringMoney;
  low_usage_yearly: RecurringMoney;
  items: RecurringChargeItem[];
  alerts: RecurringChargeAlert[];
  other_accounts_count: number;
}

export interface UpdateRecurringChargeBody { is_low_usage?: boolean; dismissed?: boolean }

const base = (cardId: number) => `/credit-cards/${cardId}/recurring-charges`;
const params = (organizationId: string) => ({ params: { organization_id: organizationId } });

/** Itens, totais e avisos do cartão. Erro sobe como erro: nunca vira lista vazia. */
export const getRecurringCharges = async (
  cardId: number,
  organizationId: string,
  locale?: 'pt-BR' | 'en'
): Promise<RecurringChargesResponse> => {
  const response = await apiClient.get<RecurringChargesResponse>(base(cardId), {
    params: { organization_id: organizationId, ...(locale ? { locale } : {}) },
  });
  return response.data;
};

/** "Não é assinatura" (`dismissed`) e "Uso pouco" (`is_low_usage`). Desfazer = o mesmo pedido com o valor contrário. */
export const updateRecurringCharge = async (
  cardId: number,
  key: string,
  body: UpdateRecurringChargeBody,
  organizationId: string
): Promise<RecurringChargeItem> => {
  const response = await apiClient.patch<RecurringChargeItem>(`${base(cardId)}/${encodeURIComponent(key)}`, body, params(organizationId));
  return response.data;
};

/** "Entendi": trata o aviso. */
export const ackRecurringChargeAlert = async (
  cardId: number,
  alertId: string,
  organizationId: string
): Promise<RecurringChargeAlert> => {
  const response = await apiClient.post<RecurringChargeAlert>(`${base(cardId)}/alerts/${encodeURIComponent(alertId)}/ack`, undefined, params(organizationId));
  return response.data;
};

/** Desfaz o "Entendi". */
export const unackRecurringChargeAlert = async (
  cardId: number,
  alertId: string,
  organizationId: string
): Promise<RecurringChargeAlert> => {
  const response = await apiClient.delete<RecurringChargeAlert>(`${base(cardId)}/alerts/${encodeURIComponent(alertId)}/ack`, params(organizationId));
  return response.data;
};
