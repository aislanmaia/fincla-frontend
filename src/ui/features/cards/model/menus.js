import { monthName, toCents } from "./format.js";
import { canConferir, invoiceSituation, markPaidAvailability, reconciliationState } from "./invoiceStatus.js";
import { cardTitle } from "./cardLabels.js";

const SETTINGS = { id: "settings", label: "Ajustes do cartão", next: "settings" };
const item = (id, label, extra = {}) => ({ id, label, ...extra });
const settingsSection = () => ({ title: null, items: [{ ...SETTINGS }] });

const SITUATION_WORD = { open: "aberta", empty: "aberta", closed: "fechada", overdue: "vencida", "no-value": "fechada", paid: "paga" };

/**
 * MN.01: itens do "⋯" da aba Faturas, em seções ([{ title, items: [{ id, label, next? }] }]; o divisor é a quebra de seção).
 * `invoice` = a fatura aberta na tela (normalizada). Cartão arquivado: só Exportar fatura, Ver todas as faturas e Ajustes.
 */
export function invoiceMenuItems({ invoice, today = null, role, hasBulkImport = true, archived = false, lastReconciliation = null }) {
  const situation = invoiceSituation(invoice, today);
  const title = `Fatura de ${monthName(invoice.month)} · ${SITUATION_WORD[situation.kind]}`;
  if (archived) {
    return [
      { title, items: [item("export-invoice", "Exportar fatura")] },
      { title: "Faturas", items: [item("all-invoices", "Ver todas as faturas")] },
      settingsSection(),
    ];
  }
  const rec = reconciliationState(lastReconciliation, invoice.currency);
  const invoiceItems = [];
  if (markPaidAvailability(invoice).available) invoiceItems.push(item("mark-paid", "Marcar como paga"));
  if (invoice.status === "paid") invoiceItems.push(item("undo-payment", "Desfazer pagamento"));
  if (canConferir({ role, hasBulkImport })) invoiceItems.push(item("reconcile", rec.kind === "nunca" ? "Conciliar com a fatura do banco" : "Conciliar novamente"));
  invoiceItems.push(item("export-invoice", "Exportar fatura"), item("invoice-note", "Anotação da fatura"));
  return [
    { title, items: invoiceItems },
    { title: "Faturas", items: [item("new-purchase", "Lançar compra"), item("new-refund", "Lançar estorno"), item("all-invoices", "Ver todas as faturas")] },
    settingsSection(),
  ];
}

/** MN.02: "⋯" do Extrato. "Assistente" só no celular (no computador é o botão EX.04). */
export function ledgerMenuItems({ isMobile = false, archived = false } = {}) {
  // Cartão arquivado não tem ação de mudança (§5 Moldura): sem lançar, selecionar e Assistente.
  const items = archived
    ? [item("export-entries", "Exportar lançamentos"), item("display", "Exibição")]
    : [item("new-purchase", "Lançar compra"), item("select", "Selecionar lançamentos"), item("export-entries", "Exportar lançamentos"), item("display", "Exibição")];
  if (isMobile && !archived) items.push(item("assistant", "Assistente"));
  return [{ title: null, items }, settingsSection()];
}

/** MN.03: "⋯" de Compromissos. */
export function commitmentsMenuItems({ archived = false } = {}) {
  return [
    { title: null, items: [...(archived ? [] : [item("add-subscription", "Adicionar assinatura")]), item("chart-period", "Período do gráfico"), item("all-recurrences", "Ver todas as recorrências")] },
    settingsSection(),
  ];
}

/**
 * AJ.01: "Ajustes do cartão". Arquivado: só Exportar e Desarquivar. O papel não muda nada aqui (a única trava por papel
 * nas telas de cartão é o conferir).
 */
export function cardSettingsItems({ card, archived = false }) {
  const chevron = true;
  const items = archived
    ? [item("export", "Exportar lançamentos do cartão", { chevron }), item("unarchive", "Desarquivar", { chevron })]
    : [
        item("edit", "Editar cartão", { chevron }),
        item("limit", toCents(card?.credit_limit) ? "Alterar limite" : "Informar limite", { chevron }),
        item("notes", "Anotações do cartão", { chevron }),
        item("export", "Exportar lançamentos do cartão", { chevron }),
        item("archive", "Arquivar cartão", { chevron, tone: "danger" }),
      ];
  return { title: "Ajustes do cartão", subtitle: `${cardTitle(card)} · vale para todas as faturas`, items };
}
