import { Check } from "lucide-react";

import { Btn } from "../../components/primitives.jsx";
import { RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { cardBox } from "./CommitmentsCard.jsx";

/** CC.70 (computador): no lugar dos blocos quando o cartão não tem parcelas nem assinaturas (as duas fontes responderam e vieram vazias). */
export function CommitmentsEmptyState({ archived, onAddSubscription, onSeeAll, mobile = false }) {
  if (mobile) {
    return (
      <section data-testid="commitments-empty" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, padding: `${SPACE[28]}px ${SPACE[20]}px`, marginTop: SPACE[8], display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: SPACE[8] }}>
        <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: RADIUS.panel, background: T.grayLight, color: T.ink, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Check size={22} aria-hidden="true" /></span>{/* tokens-ok: caixa do ícone 48×48 (CC.70) */}
        <h2 style={{ ...TYPE.sheetTitle, color: T.ink, margin: 0 }}>Nada comprometido neste cartão</h2>
        <p style={{ ...TYPE.support, color: T.inkLight, margin: 0 }}>Sem parcelas e sem assinaturas cobradas aqui. Quando você comprar parcelado, ou o Fincla encontrar uma cobrança que se repete nas faturas, ela aparece nesta aba.</p>
        {archived ? null : <Btn variant="secondary" size="xl" style={{ ...TYPE.rowName, height: TOUCH_TARGET, marginTop: SPACE[6], borderRadius: RADIUS.chip }} onClick={onAddSubscription}>Adicionar assinatura</Btn>}
        <button type="button" onClick={onSeeAll} style={{ ...TYPE.link, minHeight: TOUCH_TARGET, padding: 0, color: T.blue, background: "none", border: "none", cursor: "pointer" }}>Ver todas as recorrências</button>
      </section>
    );
  }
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
