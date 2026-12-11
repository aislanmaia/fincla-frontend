/**
 * Ponte do formato novo (`toSubmitData`, 00-contract.md) para o formato que o resto do app ainda lê
 * (`onboardingData`: Configurações, "Primeiros passos", pré-visualização da receita recorrente).
 */
export function toLegacyOnboardingData(data, organizationName = "") {
  const income = data?.income;
  const fixed = income?.kind === "fixed";
  return {
    orgNome: organizationName || (data?.firstName ? `Finanças de ${data.firstName}` : "Minhas finanças"),
    orgTipo: "personal",
    orgMoeda: "BRL",
    membros: [],
    temRec: fixed ? "sim" : "nao",
    recVal: fixed ? income.amount : "",
    recDia: fixed ? String(income.day) : "",
    recDesc: "Receita mensal",
    recTipo: "fixo",
  };
}
