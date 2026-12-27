/**
 * Aviso pendente de revisão de acesso, guardado no aparelho. A recuperação de senha pelo link do e-mail não entra no app
 * sozinha (volta ao login) e a tela não sabe quem é a pessoa: o aviso é do aparelho, e vale para o próximo login nele.
 */
const KEY = "fincla_access_review_pending";

export function markAccessReviewPending() {
  try { window.localStorage.setItem(KEY, "1"); } catch { /* sem armazenamento: sem aviso, a troca vale igual */ }
}

export function hasPendingAccessReview() {
  try { return window.localStorage.getItem(KEY) === "1"; } catch { return false; }
}

/** Lê e apaga numa só ação: o aviso aparece uma vez só. */
export function consumePendingAccessReview() {
  if (!hasPendingAccessReview()) return false;
  try { window.localStorage.removeItem(KEY); } catch { /* idem */ }
  return true;
}
