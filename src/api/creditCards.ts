// api/creditCards.ts
//
// Limite, uso e compromissos chegam na forma canônica (fincla-api#132/#133).
// `unwrapMoney` desembrulha em qualquer profundidade — enumerar campo a campo é
// onde se esquece um, e um esquecido vira "R$ NaN" na tela.
import apiClient from './client';
import { toCurrency, unwrapMoney } from './money';
import { emitCreditCardCreated, onCreditCardCreated } from './creditCardEvents';
import type {
  CreateCreditCardRequest,
  UpdateCreditCardRequest,
  CreditCard,
  InvoiceResponse,
  InvoiceHistoryResponse,
  InvoiceMarkPaidResponse,
  MarkInvoicePaidRequest,
  MoveInstallmentRequest,
  MoveInstallmentResponse,
  FutureCommitmentsResponse,
  ConsolidatedCommitmentsResponse,
  OverdueInvoicesResponse,
  OverdueMoney,
} from './types';

/** Conferência mais recente concluída da fatura (BE-15). `final_difference` = banco − Fincla (desembrulhado; a moeda é a do cartão). */
export interface LastReconciliation {
  import_id: string;
  concluded_at: string;
  final_difference: number | null;
}

/** `InvoiceResponse` + `last_reconciliation`: `null` = nunca conferida; ausente = resposta antiga (desconhecido). */
export type CardInvoiceResponse = InvoiceResponse & {
  last_reconciliation?: LastReconciliation | null;
  /** BE-7: a fatura foi conferida com o extrato. Ausente = resposta antiga (desconhecido, nunca `false`). */
  reconciled?: boolean;
  /** BE-7: a conta que pagou a fatura; `null` = não paga (ou paga sem conta). Ausente = resposta antiga. */
  paid_account_id?: string | null;
};

export interface ByInvoiceInstallment {
  transaction_id: number;
  series_id: string | null;
  description: string;
  amount: number | null;
  installment_number: number;
  total_installments: number;
  due_date: string;
  purchase_date: string | null;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
}

/** Uma fatura (mês do fechamento) de `future-commitments.by_invoice` (BE-3). Dinheiro desembrulhado, na moeda do cartão. */
export interface ByInvoiceEntry {
  invoice: { year: number; month: number };
  status: 'open' | 'closed' | 'overdue' | 'forecast';
  installments_amount: number | null;
  recurring_posted_amount: number | null;
  posted_amount: number | null;
  expected_monthly_amount: number | null;
  expected_annual_amount: number | null;
  expected_recurring_amount: number | null;
  projected_total: number | null;
  installments?: ByInvoiceInstallment[];
}

export type FutureCommitmentsWithByInvoice = FutureCommitmentsResponse & { by_invoice?: ByInvoiceEntry[] };

/**
 * Lista todos os cartões de crédito de uma organização
 */
export const listCreditCards = async (
  organizationId: string,
  { includeArchived = false }: { includeArchived?: boolean } = {}
): Promise<CreditCard[]> => {
  const response = await apiClient.get<CreditCard[]>(
    '/credit-cards',
    {
      // BE-12: o padrão do servidor é só ativos; o parâmetro só vai quando pedido (a chamada antiga não muda).
      params: { organization_id: organizationId, ...(includeArchived ? { include_archived: true } : {}) },
    }
  );
  return unwrapMoney(response.data);
};

/**
 * Obtém um cartão de crédito específico
 */
export const getCreditCard = async (
  cardId: number,
  organizationId: string
): Promise<CreditCard> => {
  const response = await apiClient.get<CreditCard>(
    `/credit-cards/${cardId}`,
    {
      params: { organization_id: organizationId },
    }
  );
  return unwrapMoney(response.data);
};

/**
 * Cria um novo cartão de crédito
 */
export const createCreditCard = async (
  card: CreateCreditCardRequest
): Promise<CreditCard> => {
  const response = await apiClient.post<CreditCard>(
    '/credit-cards',
    card
  );
  const created = unwrapMoney(response.data);
  emitCreditCardCreated(card.organization_id);
  return created;
};

export { onCreditCardCreated };

/**
 * Atualiza um cartão de crédito existente
 */
export const updateCreditCard = async (
  cardId: number,
  data: UpdateCreditCardRequest
): Promise<CreditCard> => {
  const { organization_id, ...updates } = data;
  const response = await apiClient.patch<CreditCard>(
    `/credit-cards/${cardId}`,
    updates,
    {
      params: { organization_id },
    }
  );
  return unwrapMoney(response.data);
};

/**
 * Cancela a mudança de vencimento/fechamento agendada (a que ainda não começou). 409 se não há nenhuma.
 */
export const cancelScheduledCycleChange = async (
  cardId: number,
  organizationId: string
): Promise<CreditCard> => {
  const response = await apiClient.delete<CreditCard>(
    `/credit-cards/${cardId}/scheduled-cycle`,
    { params: { organization_id: organizationId } }
  );
  return unwrapMoney(response.data);
};

/** BE-12: as contagens das confirmações de arquivar e excluir (também de cartão arquivado). Nunca `null`: sem nada, `0` e `0`. */
export interface CardCounts {
  invoices_count: number;
  purchases_count: number;
}

export const getCardCounts = async (
  cardId: number,
  organizationId: string
): Promise<CardCounts> => {
  const response = await apiClient.get<CardCounts>(`/credit-cards/${cardId}/counts`, {
    params: { organization_id: organizationId },
  });
  return response.data;
};

/**
 * Deleta um cartão de crédito
 */
export const deleteCreditCard = async (
  cardId: number,
  organizationId: string
): Promise<void> => {
  await apiClient.delete(`/credit-cards/${cardId}`, {
    params: { organization_id: organizationId },
  });
};

/**
 * Obtém a fatura de um cartão de crédito para um mês específico
 */
export const getCreditCardInvoice = async (
  cardId: number,
  year: number,
  month: number,
  organizationId: string,
  { includeMetrics = false, includeChanges = false, emptyAsNull = false }: { includeMetrics?: boolean; includeChanges?: boolean; emptyAsNull?: boolean } = {}
): Promise<CardInvoiceResponse | null> => {
  const response = await apiClient.get<CardInvoiceResponse | null>(
    `/credit-cards/${cardId}/invoices/${year}/${month}`,
    {
      params: { organization_id: organizationId, ...(includeMetrics ? { include_metrics: true } : {}), ...(includeChanges ? { include_changes: true } : {}), ...(emptyAsNull ? { empty_as_null: true } : {}) },
    }
  );
  if (response.data === null) return null;
  const currency = toCurrency(response.data.total_amount);
  return { ...unwrapMoney(response.data), currency };
};

/**
 * Fatura em aberto do cartão (a que ainda aceita lançamentos), sem informar ano e mês.
 * Com empty_as_null, a ausência de lançamentos retorna 200 com null.
 */
export const getCurrentCreditCardInvoice = async (
  cardId: number,
  organizationId: string,
  { emptyAsNull = false }: { emptyAsNull?: boolean } = {}
): Promise<CardInvoiceResponse | null> => {
  const response = await apiClient.get<CardInvoiceResponse | null>(
    `/credit-cards/${cardId}/invoices/current`,
    {
      params: { organization_id: organizationId, ...(emptyAsNull ? { empty_as_null: true } : {}) },
    }
  );
  return response.data === null ? null : unwrapMoney(response.data);
};

/**
 * Obtém o histórico de faturas de um cartão
 */
export const getInvoiceHistory = async (
  cardId: number,
  organizationId: string,
  months: number = 6,
  includeCategorySeries: boolean = false,
  includeCommitments: boolean = false
): Promise<InvoiceHistoryResponse> => {
  const response = await apiClient.get<InvoiceHistoryResponse>(
    `/credit-cards/${cardId}/invoices/history`,
    {
      params: { organization_id: organizationId, months, ...(includeCategorySeries ? { include_category_series: true } : {}), ...(includeCommitments ? { include_commitments: true } : {}) },
    }
  );
  const data = {
    ...response.data,
    monthly_data: response.data.monthly_data.map((row) => ({
      ...row,
      total_amount_currency: toCurrency(row.total_amount) ?? row.total_amount_currency ?? null,
      ...(includeCommitments ? {
        installments_amount_currency: toCurrency(row.installments_amount),
        recurrences_amount_currency: toCurrency(row.recurrences_amount),
        recurring_charges_amount_currency: toCurrency(row.recurring_charges_amount),
        commitments_category_breakdown: row.commitments_category_breakdown?.map((category) => ({
          ...category,
          installments_amount_currency: toCurrency(category.installments_amount),
          recurrences_amount_currency: toCurrency(category.recurrences_amount),
          recurring_charges_amount_currency: toCurrency(category.recurring_charges_amount),
        })),
      } : {}),
    })),
  };
  return unwrapMoney(data);
};

/** Resposta de mark-paid/unmark-paid com a conta que pagou (BE-8): `null` quando a fatura não está paga. */
export type InvoicePaymentResponse = InvoiceMarkPaidResponse & { paid_account_id?: string | null };

/** Corpo de mark-paid (BE-8): data e conta, ambas opcionais. */
export type MarkInvoicePaidBody = MarkInvoicePaidRequest & { account_id?: string };

/** Alvo de mover parcela (BE-6): sem `scope` o servidor move a compra inteira (chamada antiga). */
export type MoveInstallmentTarget = MoveInstallmentRequest & { scope?: 'single' | 'following' };

/**
 * Marca uma fatura como paga. `accountId` = conta de onde o valor sai (na moeda do cartão; 422 INVOICE_PAYMENT_ACCOUNT_INVALID
 * se não for). Sem data e sem conta, o corpo vai vazio (comportamento de antes).
 */
export const markInvoicePaid = async (
  cardId: number,
  year: number,
  month: number,
  organizationId: string,
  paidDate?: string,
  accountId?: string
): Promise<InvoicePaymentResponse> => {
  const body: MarkInvoicePaidBody = { ...(paidDate ? { paid_date: paidDate } : {}), ...(accountId ? { account_id: accountId } : {}) };
  const response = await apiClient.patch<InvoicePaymentResponse>(
    `/credit-cards/${cardId}/invoices/${year}/${month}/mark-paid`,
    body,
    { params: { organization_id: organizationId } }
  );
  return unwrapMoney(response.data);
};

/**
 * Desfaz a marcação de pagamento de uma fatura
 */
export const unmarkInvoicePaid = async (
  cardId: number,
  year: number,
  month: number,
  organizationId: string
): Promise<InvoicePaymentResponse> => {
  const response = await apiClient.patch<InvoicePaymentResponse>(
    `/credit-cards/${cardId}/invoices/${year}/${month}/unmark-paid`,
    {},
    { params: { organization_id: organizationId } }
  );
  return unwrapMoney(response.data);
};

/**
 * Move uma parcela (transação) para uma fatura diferente (mês/ano).
 * Modelo occurrence-based: a parcela é uma transação; as demais parcelas da
 * mesma compra (série) são reposicionadas automaticamente em torno da âncora.
 */
export const moveInstallmentToInvoice = async (
  cardId: number,
  transactionId: number,
  organizationId: string,
  target: MoveInstallmentTarget
): Promise<MoveInstallmentResponse> => {
  const response = await apiClient.patch<MoveInstallmentResponse>(
    `/credit-cards/${cardId}/installments/${transactionId}/move-invoice`,
    target,
    {
      params: { organization_id: organizationId },
    }
  );

  return unwrapMoney(response.data);
};

/**
 * Retorna uma visão consolidada dos compromissos futuros de um cartão específico
 */
export const getFutureCommitments = async (
  cardId: number,
  organizationId: string,
  months: number = 6,
  includeInventory: boolean = false,
  includeRemaining: boolean = false
): Promise<FutureCommitmentsWithByInvoice> => {
  const response = await apiClient.get<FutureCommitmentsWithByInvoice>(
    `/credit-cards/${cardId}/future-commitments`,
    {
      params: { organization_id: organizationId, months, ...(includeInventory ? { include_inventory: true } : {}), ...(includeRemaining ? { include_remaining: true } : {}) },
    }
  );
  const data = includeInventory || includeRemaining ? {
    ...response.data,
    monthly_breakdown: includeInventory ? response.data.monthly_breakdown.map((row) => ({
      ...row,
      installments: row.installments?.map((item) => ({ ...item, amount_currency: toCurrency(item.amount) })),
      recurrences: row.recurrences?.map((item) => ({ ...item, amount_currency: toCurrency(item.amount) })),
    })) : response.data.monthly_breakdown,
    remaining_balance: includeRemaining && response.data.remaining_balance ? {
      ...response.data.remaining_balance,
      gross_amount_currency: toCurrency(response.data.remaining_balance.gross_amount),
      linked_refunds_amount_currency: toCurrency(response.data.remaining_balance.linked_refunds_amount),
      net_amount_currency: toCurrency(response.data.remaining_balance.net_amount),
      series: response.data.remaining_balance.series.map((item) => ({
        ...item,
        remaining_amount_currency: toCurrency(item.remaining_amount),
        linked_refunds_amount_currency: toCurrency(item.linked_refunds_amount),
        next_amount_currency: toCurrency(item.next_amount),
      })),
    } : response.data.remaining_balance,
  } : response.data;
  return unwrapMoney(data);
};

/**
 * Retorna uma visão consolidada de TODOS os cartões da organização
 */
export const getConsolidatedCommitments = async (
  organizationId: string,
  months: number = 6
): Promise<ConsolidatedCommitmentsResponse> => {
  const response = await apiClient.get<ConsolidatedCommitmentsResponse>(
    '/credit-cards/consolidated-commitments',
    {
      params: { organization_id: organizationId, months },
    }
  );
  return unwrapMoney(response.data);
};

export interface InvoiceNote { text: string; updated_at: string }

/** Anotação da fatura (cartão + ano + mês). `null` = nunca houve anotação; texto vazio é diferente. */
export const getInvoiceNote = async (cardId: number, organizationId: string, year: number, month: number): Promise<InvoiceNote | null> => {
  const response = await apiClient.get<{ note: InvoiceNote | null }>(
    `/credit-cards/${cardId}/invoices/${year}/${month}/note`,
    { params: { organization_id: organizationId } }
  );
  return response.data.note;
};

export const saveInvoiceNote = async (cardId: number, organizationId: string, year: number, month: number, text: string): Promise<InvoiceNote> => {
  const response = await apiClient.put<{ note: InvoiceNote }>(
    `/credit-cards/${cardId}/invoices/${year}/${month}/note`,
    { text },
    { params: { organization_id: organizationId } }
  );
  return response.data.note;
};

/**
 * Faturas vencidas e não pagas da organização, numa só chamada (todas as moedas, todos os cartões).
 *
 * Não passa por `unwrapMoney`: ele colapsa `{amount, currency}` num número e a moeda se perde, e aqui
 * a moeda É a resposta (duas moedas nunca são somadas).
 */
export const getOverdueInvoices = async (
  organizationId: string,
  limit: number = 20
): Promise<OverdueInvoicesResponse> => {
  const response = await apiClient.get<{
    count: number;
    total_amount: { amount: string; currency: string } | null;
    by_currency: { amount: string; currency: string }[];
    oldest_due_date: string | null;
    items: (Omit<OverdueInvoicesResponse['items'][number], 'amount'> & { amount: { amount: string; currency: string } | null })[];
  }>('/credit-cards/overdue-invoices', { params: { organization_id: organizationId, limit } });
  const money = (wire: { amount: string; currency: string } | null): OverdueMoney | null => {
    const amount = wire ? Number(wire.amount) : NaN;
    return wire && Number.isFinite(amount) ? { amount, currency: wire.currency } : null;
  };
  const data = response.data;
  return {
    count: data.count,
    total_amount: money(data.total_amount),
    by_currency: data.by_currency.map(money).filter((value): value is OverdueMoney => value !== null),
    oldest_due_date: data.oldest_due_date,
    items: data.items.map((item) => ({ ...item, amount: money(item.amount) })),
  };
};
