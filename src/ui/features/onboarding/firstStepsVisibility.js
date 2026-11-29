/**
 * O bloco "Primeiros passos" da Visão Geral só aparece quando o dado dele (a leitura de transações, orçamentos
 * e metas) já disse que falta passo. Nunca "por padrão" para depois sumir quando a leitura chega: isso empurrava
 * a página 66 px (computador) / 160 px (celular) a cada visita.
 */
export function shouldShowFirstSteps({ activeSegment, onboardingData, dismissed, probe }) {
  if (activeSegment !== "dashboard" || !onboardingData || dismissed) return false;
  if (!probe?.loaded) return false;
  return !(probe.completedTx && probe.completedBudget);
}

/**
 * Enquanto a leitura que decide o bloco ainda não voltou, o lugar dele fica reservado se na última visita (desta
 * organização, nesta largura) ele estava na tela: `height` é a altura guardada. Sem altura guardada, nada é reservado.
 */
export function shouldReserveFirstSteps({ activeSegment, onboardingData, dismissed, probe, hadFirstSteps, height, hasOrganization = false }) {
  // Sem `onboardingData` COM organização ativa ainda é "não sei" (o app o preenche com a organização logo depois do 1º quadro):
  // vale a última visita, como na casca. Sem organização nenhuma não há bloco.
  if (activeSegment !== "dashboard" || (!onboardingData && !hasOrganization) || dismissed) return false;
  if (probe?.loaded) return false;
  return Boolean(hadFirstSteps) && height > 0;
}
