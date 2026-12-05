import { CommitmentsFilterEmpty } from "./CommitmentsFilterEmpty.jsx";

/** CC.70: no lugar dos blocos quando o cartão não tem parcelas nem assinaturas (as duas fontes responderam e vieram vazias). Mesma linguagem da tela vazia de Cartões. */
export function CommitmentsEmptyState({ archived, onAddSubscription, onSeeAll, mobile = false }) {
  return <CommitmentsFilterEmpty kind="all" testId="commitments-empty" archived={archived} mobile={mobile} onAction={onAddSubscription} onSeeAll={onSeeAll} />;
}
