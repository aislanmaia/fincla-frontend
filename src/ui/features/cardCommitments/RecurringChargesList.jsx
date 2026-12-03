import { ListRow, RowGroup } from "../../components/RowGroup.jsx";
import { SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { Skel } from "./CommitmentsCard.jsx";
import { sortCharges } from "./RecurringChargesTable.jsx";
import { ddmm, fmtCents, toCents } from "../cards/model/format.js";

const INLINE_HIT = "-13px 0"; // tokens-ok: alvo de 44 num link em linha sem aumentar a linha

/** Pure (CC.31): the detail line of a subscription row: "todo mês · próxima 05/12", with price rise "era R$ x", "uso pouco" or "anual · renova 12/12". */
export function chargeMeta(item, currency) {
  const next = item.next_charge ? ddmm(item.next_charge.date) : "—";
  if (item.cadence === "annual") return `anual · renova ${next}`;
  if (item.previous_amount) return <>todo mês · <span style={{ ...TYPE.chipLabel, color: T.amberDeep }}>{`era ${fmtCents(toCents(item.previous_amount), currency)}`}</span></>;
  if (item.is_low_usage) return "todo mês · uso pouco";
  return `todo mês · próxima ${next}`;
}

/**
 * CC.28–CC.35: "Assinaturas neste cartão · N" no celular (maior valor por ano primeiro): nome, detalhe, valor e a data da próxima
 * cobrança sob ele, "›"; toque abre o detalhe (`onOpen(item, event)`). Rodapé: só as cobradas neste cartão + "Ver todas as recorrências".
 */
export function RecurringChargesList({ resource, currency, otherAccountsCount, onOpen, onSeeAll, showError = true }) {
  if (resource.status === "error") return showError ? <div data-testid="subscriptions-section"><SectionError text="Não foi possível carregar as assinaturas." onRetry={resource.retry} /></div> : null;
  if (resource.status !== "ready") return <div data-testid="subscriptions-section"><Skel height={96} /></div>;
  const items = sortCharges(resource.items, "year");
  if (items.length === 0) return null;
  const monthly = toCents(resource.totals?.monthly);
  return (
    <div data-testid="subscriptions-section" style={{ display: "flex", flexDirection: "column", gap: SPACE[6] }}>
      <RowGroup title={`Assinaturas neste cartão · ${items.length}`} aside={<span style={{ ...TYPE.rowMeta, color: T.inkGhost, whiteSpace: "nowrap" }}>{`${fmtCents(monthly, currency)}/mês`}</span>}>
        {items.map((item) => (
          <ListRow key={item.key} name={item.name} meta={<span style={{ whiteSpace: "nowrap" }}>{chargeMeta(item, currency)}</span>} chevron onPress={(event) => onOpen(item, event)}
            value={<span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: SPACE[2] }}><span style={{ ...MONEY_SIZES.row, color: T.ink }}>{fmtCents(toCents(item.current_amount), currency)}</span><span style={{ ...TYPE.note, color: T.inkLight }}>{item.next_charge ? ddmm(item.next_charge.date) : "—"}</span></span>} />
        ))}
      </RowGroup>
      <span data-testid="subscriptions-footer" style={{ ...TYPE.note, color: T.inkLight }}>
        Só as cobradas neste cartão.{" "}
        <button type="button" onClick={onSeeAll} style={{ ...TYPE.chipLabel, display: "inline-flex", alignItems: "center", minHeight: TOUCH_TARGET, margin: INLINE_HIT, padding: 0, color: T.blue, background: "none", border: "none", cursor: "pointer", verticalAlign: "middle" }}>Ver todas as recorrências</button>
        {otherAccountsCount > 0 ? ` (+${otherAccountsCount} em outras contas)` : ""}
      </span>
    </div>
  );
}
