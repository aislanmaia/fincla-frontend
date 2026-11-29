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
