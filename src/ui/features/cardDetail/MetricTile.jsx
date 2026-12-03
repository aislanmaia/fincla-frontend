import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SPACE, T } from "../../tokens.js";
import { SkelText } from "../../components/Skeleton.jsx";

const COLORS = { up: T.redDeep, down: T.greenDeep, neutral: T.ink };

/**
 * FA.11–FA.14: uma das 3 métricas do painel. 1ª linha = rótulo, 2ª = número (+ selo), última = apoio; a barra (limite)
 * entra em `children`, entre o número e o apoio. `tone`: aumento `T.redDeep`, queda `T.greenDeep`, neutro `T.ink`.
 * `loading`: esqueleto com a medida final (§5).
 */
export function MetricTile({ label, value, tone = "neutral", badge = null, support = null, dot = false, compactValue = false, children = null, loading = false, testId }) {
  return (
    <div data-testid={testId} style={{ display: "flex", flexDirection: "column", gap: SPACE[4], minWidth: 0 }}>
      <span style={{ ...TYPE.note, color: T.inkLight }}>{label}</span>
      {loading ? <SkelText sample="+R$ 473,95" style={MONEY_SIZES.metric} /> : (
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[8], flexWrap: "wrap" }}>
          {dot ? <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: T.amber, flexShrink: 0 }} /> : null}{/* tokens-ok: ponto âmbar do "Limite: conferir" (TI.47) */}
          <span style={{ ...(compactValue ? TYPE.rowName : MONEY_SIZES.metric), color: COLORS[tone] ?? T.ink }}>{value}</span>
          {badge ? <span style={{ ...TYPE.verdict, background: T.amberLight, color: T.amberInk, padding: "3px 10px", borderRadius: 999 }}>{badge}</span> : null}{/* tokens-ok: selo "Atenção" (FA.13) */}
        </span>
      )}
      {loading ? <SkelText sample="outubro fechou em R$ 1.164,30" style={TYPE.note} /> : (<>{children}{support ? <span style={{ ...TYPE.note, color: T.inkLight }}>{support}</span> : null}</>)}
    </div>
  );
}
