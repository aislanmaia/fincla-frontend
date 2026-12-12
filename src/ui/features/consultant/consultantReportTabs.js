/**
 * Catálogo das abas do relatório do cliente (S3), fiel à referência de design.
 * Ids em inglês (estado/URL futura), labels PT-BR, ícone por aba. `soon: true` =
 * aba ainda não implementada (desabilitada com selo "em breve"). Ativas: "Visão
 * geral" (RF.1b), "Transações" (RF.2), "Cartões" (RF.3) e "Categorias" (RF.4) e "Dívidas" (só leitura, espelha a lista do piloto).
 */
export const CLIENT_REPORT_TABS = [
  { id: "overview", label: "Visão geral", icon: "layout", soon: false },
  { id: "transactions", label: "Transações", icon: "repeat", soon: false },
  { id: "cards", label: "Cartões", icon: "card", soon: false },
  { id: "categories", label: "Categorias", icon: "bar", soon: false },
  { id: "debts", label: "Dívidas", icon: "home", soon: false },
];

/** A aba padrão (primeira ativa). */
export const DEFAULT_CLIENT_REPORT_TAB = "overview";
