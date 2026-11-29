// O que o topo do celular mostra em cada rota (final-topo-celular):
// - `main`: tela principal. Título grande na própria tela; ao rolar, a barra compacta de 44 px.
// - `inner`: tela de dentro. Barra compacta desde o início, com "‹ <tela de cima>" e o título no centro.

import { cardHubTarget } from "../routing/cardNav.js";

const MAIN_TITLES = {
  dashboard: "Início",
  transactions: "Transações",
  planning: "Planejar",
  recurring: "Recorrências",
  rhythm: "Ritmo de gastos",
  accounts: "Contas",
  cards: "Cartões",
  reports: "Relatórios",
  profile: "Perfil",
};

export function mobileTopConfig(pathname) {
  const parts = String(pathname ?? "").split("/").filter(Boolean);
  const [seg, id, third, year, month, fifth] = parts;
  if (seg === "cards" && id) {
    const back = { label: "Cartões", ...cardHubTarget(id) };
    if (third === "invoices" && year && month) {
      if (fifth === "transactions") {
        return { kind: "inner", title: "Lançamentos da fatura", back: { label: "Fatura", to: `/cards/${id}/invoices/${year}/${month}` } };
      }
      return { kind: "inner", title: "Fatura", back };
    }
    if (third === "reconcile") return { kind: "inner", title: parts[4] === "undo" ? "Desfazer importação" : "Conciliar fatura", back };
    if (third === "commitments") return { kind: "inner", title: "Compromissos", back };
    return { kind: "inner", title: "Lançamentos do cartão", back };
  }
  if (seg === "accounts" && id) {
    return { kind: "inner", title: third === "reconcile" && parts[4] === "undo" ? "Desfazer importação" : "Conciliar extrato", back: { label: "Contas", to: "/accounts" } };
  }
  const key = seg ?? "dashboard";
  return { kind: "main", title: MAIN_TITLES[key] ?? "Início" };
}

/**
 * Quanto o shell reserva no topo do conteúdo. Tela principal: só a área segura, porque o título grande é o da
 * própria tela e a barra compacta só aparece depois que o rolador anda. Tela de dentro: a barra compacta está
 * sempre ali, então o conteúdo começa abaixo dela.
 */
export function mobileTopMode(config) {
  return config.kind === "inner" ? "compact" : "large";
}
