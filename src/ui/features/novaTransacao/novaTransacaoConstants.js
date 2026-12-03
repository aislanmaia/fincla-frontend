/* ─── Constantes do drawer Nova Transação ─────────────────── */

/** Cartões "fallback" exibidos no picker quando ainda não há cards carregados da API. */
export const MOCK_CARTOES_MODAL = [
  { id: "nubank", banco: "NUBANK", nome: "Nu Roxinho", dig: "1177", disp: 2400, moeda: "BRL", novo: false },
  { id: "itau", banco: "ITAÚ", nome: "Personnalité", dig: "0034", disp: 8000, moeda: "BRL", novo: false },
  { id: "inter", banco: "INTER", nome: "Mastercard", dig: "5521", disp: 1200, moeda: "BRL", novo: false },
  { id: "novo", banco: "", nome: "+ Novo cartão", dig: "", disp: 0, novo: true },
];

export const NOVA_TX_QUICK_DETAIL_LABELS = ["semanal", "família"];

/* ── Frequência de recorrência ── */
export const FREQ_LABELS = {
  semanal: "Semanal",
  quinzenal: "Quinzenal",
  mensal: "Mensal",
  anual: "Anual",
  personalizado: "Personalizado",
};
export const FREQ_OPTIONS = ["Semanal", "Quinzenal", "Mensal", "Anual", "Personalizado"];

/** Aceita aliases legados que podem vir de preConfig ou de séries antigas. */
export function normalizeFreqRecId(id) {
  const v = String(id || "").toLowerCase();
  if (v === "diário" || v === "diario") return "mensal";
  if (v === "custom") return "personalizado";
  if (FREQ_LABELS[v]) return v;
  return "mensal";
}

/* ── Encerramento + métodos ── */
export const ENC_LABELS = {
  "sem-fim": "Sem data fim",
  repeticoes: "Após N repetições",
  data: "Data específica",
};
export const MET_LABELS = {
  pix: "Pix",
  boleto: "Boleto",
  dinheiro: "Dinheiro",
  debito: "Débito",
  credito: "Crédito",
  transferencia: "Transferência",
};
export const METHODS_DESPESA = [
  ["pix", "Pix"],
  ["debito", "Débito"],
  ["credito", "Crédito"],
  ["dinheiro", "Dinheiro"],
  ["boleto", "Boleto"],
];
export const METHODS_RECEITA = [
  ["pix", "Pix"],
  ["dinheiro", "Dinheiro"],
  ["transferencia", "Transferência"],
];

/* ── Parcelas pré-definidas no picker rápido ── */
export const PARCELA_PRESETS = [2, 3, 4, 6, 8, 10, 12];

/* ── Calendário/datas em PT-BR ── */
export const DOW_LABELS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
export const DOW_LABELS_FULL = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
export const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
export const CUSTOM_UNIT_LABEL = {
  day: ["dia", "dias"],
  week: ["semana", "semanas"],
  month: ["mês", "meses"],
};

/* ── Stamps de hidratação ─────────────────────────────────── */

/**
 * Carimbo estável de `detailTagDisplayById` para entrar em `novaTxModalInitStamp`
 * sem variar a cada renderização.
 */
export function novaTxDetailDisplayStamp(detailTagDisplayById) {
  if (!detailTagDisplayById || typeof detailTagDisplayById !== "object") return "";
  return Object.keys(detailTagDisplayById)
    .sort()
    .map((k) => `${k}=${detailTagDisplayById[k]}`)
    .join(";");
}

/**
 * Carimbo estável do `preConfig` para o modal reaplicar o preenchimento quando o pai
 * atualiza (hidratação da URL, editar com `flushSync` + `navigate`, etc.), sem
 * reexecutar a cada render com o mesmo conteúdo.
 */
export function novaTxModalInitStamp(organizationId, novaRecorrencia, preConfig) {
  const oid = organizationId ?? "";
  if (novaRecorrencia) {
    return `${oid}|nr|${preConfig?.recId ?? ""}|${preConfig?.isEditRecorrencia ? "1" : "0"}|${preConfig?.tipo ?? ""}|${String(preConfig?.valorInicial ?? "")}|${preConfig?.desc ?? ""}|${preConfig?.freqRec ?? ""}|${String(preConfig?.cartaoId ?? "")}`;
  }
  if (preConfig == null) return `${oid}|empty`;
  const eid =
    preConfig.editingTransactionId != null && String(preConfig.editingTransactionId) !== ""
      ? String(preConfig.editingTransactionId)
      : "";
  return [
    oid,
    "tx",
    eid,
    preConfig.desc ?? "",
    String(preConfig.valorInicial ?? ""),
    preConfig.cat ?? "",
    String(preConfig.categoryTagId ?? ""),
    preConfig.categoryTagIsActive === false ? "0" : "1",
    preConfig.method ?? "",
    String(preConfig.cartaoId ?? ""),
    preConfig.dateIso ?? "",
    preConfig.dateIsoForEdit ?? "",
    preConfig.recorre ? "1" : "0",
    preConfig.modalidade ?? "",
    String(preConfig.parcelas ?? ""),
    Array.isArray(preConfig.tags) ? JSON.stringify(preConfig.tags) : "",
    Array.isArray(preConfig.detailTagIds) ? preConfig.detailTagIds.join(",") : "",
    novaTxDetailDisplayStamp(preConfig.detailTagDisplayById),
    JSON.stringify(preConfig.detailTagMetaById ?? {}),
    preConfig.novaRecorrencia ? "1" : "0",
    String(preConfig.accountId ?? ""),
  ].join("|");
}
