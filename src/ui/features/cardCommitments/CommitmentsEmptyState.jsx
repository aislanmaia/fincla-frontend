import { Btn } from "../../components/primitives.jsx";
import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { cardBox } from "./CommitmentsCard.jsx";

/** CC.70 (computador): no lugar dos blocos quando o cartão não tem parcelas nem assinaturas (as duas fontes responderam e vieram vazias). */
export function CommitmentsEmptyState({ archived, onAddSubscription, onSeeAll }) {
  return (
    <section data-testid="commitments-empty" style={{ ...cardBox, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8] }}>
      <h2 style={{ ...TYPE.cardTitle, color: T.ink, margin: 0 }}>Nada comprometido neste cartão</h2>
      <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>Sem parcelas e sem assinaturas cobradas aqui. Quando você comprar parcelado, ou o Fincla encontrar uma cobrança que se repete nas faturas, ela aparece nesta aba.</p>
      <span style={{ display: "flex", gap: SPACE[8], paddingTop: SPACE[8], flexWrap: "wrap" }}>
        {archived ? null : <Btn variant="secondary" size="md" onClick={onAddSubscription}>Adicionar assinatura</Btn>}
        <Btn variant="secondary" size="md" onClick={onSeeAll}>Ver todas as recorrências</Btn>
      </span>
    </section>
  );
}
