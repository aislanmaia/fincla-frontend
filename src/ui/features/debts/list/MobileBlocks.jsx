import React from "react";

import { RowGroup } from "../../../components/RowGroup.jsx";
import { PILL_PAD, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../../typography.js";
import { InstallmentProgress } from "../shared/InstallmentProgress.jsx";
import { CARDS_FAMILY, DEBT_FAMILY_COLOR, familyColor, familyLabel } from "../model/debtFamilies.js";
import { isDeclaredOutsideBrazil } from "../model/revolvingModel.js";
import { CardOverdueWarnings } from "./CardOverdueWarnings.jsx";
import { ABSENT, authorshipListMeta, fmtDayMonth, fmtMoney, fmtMonthName, fmtRate } from "../model/debtFormat.js";
import { aggregateText, annualRateText, groupItems, overdueSinceText, itemProgressText, rateText, rowMeta, rowTotalText } from "./listModel.js";

const Chevron = () => <span aria-hidden="true" style={{ ...TYPE.lead, color: T.inkFaint }}>›</span>;

function Pressable({ children, onPress, first, dataSpec, ariaLabel }) {
  const [hover, setHover] = React.useState(false);
  return (
    <button type="button" data-spec={dataSpec} aria-label={ariaLabel} onClick={onPress} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[4], width: "100%", minHeight: TOUCH_TARGET, boxSizing: "border-box", padding: `${SPACE[10]}px ${SPACE[14]}px`, border: 0, ...(first ? null : { borderTop: `1px solid ${T.grayLight}` }), background: hover ? T.surfaceHov : "transparent", textAlign: "left", cursor: "pointer", color: T.ink }}>
      {children}
    </button>
  );
}

/** Linha do celular (L-M7, L-M8): nome + total, credor · taxa, parcela · dia, progresso. */
function MobileRow({ item, onOpen, first }) {
  const meta = rowMeta(item);
  const rate = rateText(item);
  const late = overdueSinceText(item);
  const lender = item.counterparty_name ?? null;
  const line2 = [lender, rate ?? "sem taxa"].filter(Boolean).join(" · ");
  const line3 = item.product_type === "overdraft" ? "juros todo mês" : `${fmtMoney(item.installment_amount)} · ${item.next_installment ? fmtDayMonth(item.next_installment.due_date) : ABSENT}`;
  const extra = [itemProgressText(item)];
  if (meta.tone === "unavailable") extra.push("conta indisponível");
  const by = authorshipListMeta(item);
  if (by) extra.push(by);
  if (item.this_month?.status === "paid") extra.push(`a de ${fmtMonthName(item.this_month.due_date)} já foi paga`);
  return (
    <Pressable first={first} dataSpec="L-M7" onPress={() => onOpen(item.id)}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[8] }}>
        <span style={{ ...TYPE.cardTitleMobile, color: T.ink, minWidth: 0 }}>{item.name}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6], ...MONEY_SIZES.row }}>{rowTotalText(item)}<Chevron /></span>
      </span>
      <span style={{ ...TYPE.rowMeta, color: T.inkGhost, display: "flex", justifyContent: "space-between", gap: SPACE[8] }}>
        <span>{line2}{late ? <> · <span style={{ ...TYPE.stateTag, color: T.redDeep }}>{late}</span></> : null}</span>
        <span>{line3}</span>
      </span>
      {item.installments?.total != null ? <InstallmentProgress paid={item.installments.paid} total={item.installments.total} remaining={item.installments.remaining} isMobile showCaption={false} showNumbers={false} /> : null}
      <span data-spec="L-M8" style={{ ...TYPE.rowMeta, color: meta.tone === "unavailable" ? T.amberInk : T.inkGhost }}>{extra.join(" · ")}</span>
    </Pressable>
  );
}

const GroupTitle = ({ color, label }) => (
  <span style={{ ...TYPE.groupLabel, color: T.inkLight, display: "inline-flex", alignItems: "center", gap: SPACE[6] }}>
    <span aria-hidden="true" style={{ width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: color, flex: "none" }} />
    {label}
  </span>
);

/** Grupos do celular (L-M6): título, soma e linhas. */
export function MobileGroups({ groups, items, onOpen, single = false }) {
  return (
    <>
      {groups.map((g) => (
        <RowGroup key={g.family} title={single ? "" : <GroupTitle color={familyColor(g.family)} label={familyLabel(g.family)} />} aside={single ? null : <span data-spec="L-M6" style={{ ...TYPE.kpiLabel, color: T.ink }}>{aggregateText(g.remaining_total)}</span>}>
          {groupItems(g, items).map((item, i) => <MobileRow key={item.id} item={item} onOpen={onOpen} first={i === 0} />)}
        </RowGroup>
      ))}
    </>
  );
}

/** “Mais cara primeiro” no celular (L-M11): sem grupos; o destaque é a taxa. */
export function MobileRank({ items, onOpen, onNoteValue }) {
  const anyNoRate = items.some((i) => !i.rate);
  return (
    <>
      <RowGroup title="">
        {items.map((item, i) => {
          const rate = rateText(item);
          return (
            <div key={item.id}>
            <Pressable first={i === 0} dataSpec="L-M11" onPress={() => onOpen(item.id)}>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[8] }}>
                <span style={{ ...TYPE.cardTitleMobile, color: T.ink }}>{item.name}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6], ...MONEY_SIZES.row }}>
                  {rate ?? <span style={{ ...TYPE.stateTag, color: T.inkMid, background: T.grayLight, borderRadius: RADIUS.pill, padding: PILL_PAD }}>sem taxa</span>}<Chevron />
                </span>
              </span>
              <span style={{ ...TYPE.rowMeta, color: T.inkGhost, display: "flex", justifyContent: "space-between" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[6] }}>
                  <span aria-hidden="true" style={{ width: SPACE[8], height: SPACE[8], borderRadius: RADIUS.swatch, background: familyColor(item.family) }} />
                  {[familyLabel(item.family), item.counterparty_name].filter(Boolean).join(" · ")}
                </span>
                <span>{annualRateText(item) ?? ABSENT}</span>
              </span>
              <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{item.product_type === "overdraft" ? `saldo de hoje ${rowTotalText(item)}` : `total a pagar ${rowTotalText(item)} · parcela ${fmtMoney(item.installment_amount)}`}</span>
            </Pressable>
            {!rate && !isDeclaredOutsideBrazil(item) ? <button type="button" onClick={() => onNoteValue(item.id)} style={{ ...TYPE.link, color: T.blue, border: 0, background: "transparent", padding: `0 ${SPACE[14]}px ${SPACE[10]}px`, minHeight: TOUCH_TARGET, cursor: "pointer", textAlign: "left" }}>{item.product_type === "overdraft" ? "Informe a taxa" : "Anotar valor do banco"}</button> : null}
            </div>
          );
        })}
      </RowGroup>
      {anyNoRate ? <span style={{ ...TYPE.note, color: T.inkLight }}>Sem taxa informada vai para o fim. Anote o valor que o banco passa para quitar e o Fincla descobre a taxa.</span> : null}
    </>
  );
}

/** Cartões no celular (L-M9). */
export function MobileCards({ cards, onOpenCards, onRetry }) {
  if (cards?.status === "error") {
    return (
      <RowGroup title={<GroupTitle color={DEBT_FAMILY_COLOR[CARDS_FAMILY]} label="Cartões · só leitura" />}>
        <div data-spec="L46" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[8], padding: `${SPACE[10]}px ${SPACE[14]}px` }}>
          <span role="alert" style={{ ...TYPE.rowText, color: T.inkMid }}>Não foi possível carregar os cartões. As dívidas acima estão certas.</span>
          <button type="button" onClick={onRetry} style={{ ...TYPE.link, color: T.blue, border: 0, background: "transparent", padding: 0, minHeight: TOUCH_TARGET, cursor: "pointer" }}>Tentar de novo</button>
        </div>
      </RowGroup>
    );
  }
  if (!cards || cards.status !== "ok" || !cards.total?.total || Number(cards.total.total.amount) <= 0) return null;
  return (
    <RowGroup title={<GroupTitle color={DEBT_FAMILY_COLOR[CARDS_FAMILY]} label="Cartões · só leitura" />} aside={<span data-spec="L-M9" style={{ ...TYPE.kpiLabel, color: T.ink }}>{aggregateText(cards.total)}</span>}>
      <Pressable first onPress={onOpenCards}>
        <span style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ ...TYPE.cardTitleMobile, color: T.ink }}>Faturas e parcelas</span>
          <span style={{ ...TYPE.rowName, color: T.blue }}>Ver em Cartões›</span>
        </span>
        <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{`${aggregateText(cards.invoices_unpaid)} nas faturas · ${aggregateText(cards.future_installments)} em parcelas futuras`}</span>
      </Pressable>
      <CardOverdueWarnings cards={cards} padding={`${SPACE[4]}px ${SPACE[14]}px ${SPACE[10]}px`} />
    </RowGroup>
  );
}

export { fmtRate };
