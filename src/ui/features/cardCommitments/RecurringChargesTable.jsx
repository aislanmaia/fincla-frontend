import { useRef, useState } from "react";

import { AnchoredMenu } from "../../components/AnchoredMenu.jsx";
import { CategoryPill } from "../../components/CategoryPill.jsx";
import { Checkbox } from "../../components/Checkbox.jsx";
import { MenuItem } from "../../components/MenuSection.jsx";
import { SegmentedControl } from "../../components/SegmentedControl.jsx";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { BADGE_PAD, Skel } from "./CommitmentsCard.jsx";
import { daysBetween, ddmm, fmtCents, plural, toCents } from "../cards/model/format.js";

const GRID = "minmax(0, 1fr) 150px 150px 120px 110px 36px"; // tokens-ok: colunas da tabela (CP.46)
const MIN_WIDTH = 820; // tokens-ok: abaixo disto a tabela rola de lado dentro do quadro (T4)
const MENU_W = 220; // tokens-ok: largura do menu "⋯" da linha
const head = { ...TYPE.tableHead, color: T.inkLight };

/** Pure: ordem da tabela. "Por ano" = maior valor por ano primeiro; "Próxima cobrança" = a mais cedo primeiro (sem data, por último). */
export function sortCharges(items, order) {
  const yearly = (i) => toCents(i.yearly_amount) ?? 0;
  const next = (i) => i.next_charge?.date ?? "9999-99-99";
  return [...items].sort((a, b) => (order === "next" ? next(a).localeCompare(next(b)) : 0) || yearly(b) - yearly(a) || a.name.localeCompare(b.name, "pt"));
}

/** Menu "⋯" de uma linha (CP.61 e a lista de parcelas): botão 36×36 que abre um `AnchoredMenu` com os itens `{ id, label, tone }`. */
export function RowMenu({ ariaLabel, items, onSelect }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  return (
    <>
      <button ref={anchor} type="button" aria-label={ariaLabel} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        style={{ ...TYPE.buttonSm, width: CONTROL_H.sm, height: CONTROL_H.sm, padding: 0, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, color: T.ink, cursor: "pointer" }}>⋯</button>
      {open ? (
        <AnchoredMenu anchorRef={anchor} onClose={() => setOpen(false)} width={MENU_W} aria-label={ariaLabel} style={{ background: T.surface, borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[4] }}>
          {items.map((item) => <MenuItem key={item.id} label={item.label} tone={item.tone === "danger" ? "danger" : "default"} onSelect={() => { setOpen(false); onSelect(item); }} />)}
        </AnchoredMenu>
      ) : null}
    </>
  );
}

function Row({ item, currency, today, pending, onLowUsage, onOpen, onMenu }) {
  const days = item.cadence === "annual" && item.next_charge ? daysBetween(today, item.next_charge.date) : null;
  const renews = days != null && days >= 0 && days <= 30;
  return (
    <div data-testid="subscription-row" style={{ display: "grid", gridTemplateColumns: GRID, gap: SPACE[16], alignItems: "center", padding: `${SPACE[12]}px ${SPACE[20]}px`, borderTop: `1px solid ${T.grayLight}`, background: T.surface }}>
      <span style={{ display: "flex", flexDirection: "column", gap: SPACE[4], minWidth: 0 }}>
        <button type="button" data-testid="subscription-name" title={item.name} onClick={onOpen} style={{ ...TYPE.rowName, color: T.ink, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</button>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[6], minWidth: 0 }}>
          {item.category ? <CategoryPill name={item.category.name} color={item.category.color || null} /> : null}
          <span style={{ ...TYPE.note, color: T.inkLight, whiteSpace: "nowrap" }}>{item.cadence === "annual" ? "plano anual" : "todo mês"}</span>
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: SPACE[4] }}>
        <b style={{ ...TYPE.chipValue, color: T.ink }}>{fmtCents(toCents(item.current_amount), currency)}</b>
        {renews ? <span style={{ ...TYPE.verdict, background: T.amberLight, color: T.amberInk, padding: BADGE_PAD, borderRadius: RADIUS.pill }}>{`Renova em ${plural(days, "dia", "dias")}`}</span>
          : item.previous_amount ? <span style={{ ...TYPE.chipLabel, color: T.amberDeep }}>{`era ${fmtCents(toCents(item.previous_amount), currency)}`}</span> : null}
      </span>
      <span style={{ ...TYPE.support, color: T.ink }}>{item.next_charge ? ddmm(item.next_charge.date) : "—"}</span>
      <b style={{ ...TYPE.chipValue, color: T.ink, textAlign: "right" }}>{fmtCents(toCents(item.yearly_amount), currency)}</b>
      <Checkbox checked={item.is_low_usage} label="Uso pouco" disabled={pending} onChange={(v) => onLowUsage(item, v)} />
      <RowMenu ariaLabel="Mais ações: ver cobranças, não é assinatura" items={[{ id: "charges", label: "Ver cobranças" }, { id: "dismiss", label: "Não é assinatura" }]} onSelect={(m) => onMenu(m.id, item)} />
    </div>
  );
}

/**
 * CP.46–CP.62: a tabela de assinaturas. Linha = nome, categoria, cadência, valor (e "era"/"Renova em N dias"), próxima cobrança,
 * por ano, a caixa "Uso pouco" (grava na hora; desabilitada até a resposta) e o "⋯". Rola de lado dentro do quadro quando falta largura.
 */
export function RecurringChargesTable({ resource, currency, today, pending, otherAccountsCount, showError, onLowUsage, onOpen, onMenu, onSeeAll }) {
  const [order, setOrder] = useState("year");
  if (resource.status === "error") return showError ? <section data-testid="subscriptions-section" style={box}><SectionError text="Não foi possível carregar as assinaturas." onRetry={resource.retry} /></section> : null;
  if (resource.status !== "ready") return <section data-testid="subscriptions-section" style={box}><div style={{ padding: SPACE[16] }}><Skel height={96} /></div></section>;
  const items = sortCharges(resource.items, order);
  if (items.length === 0) return null;
  return (
    <section data-testid="subscriptions-section" aria-labelledby="subscriptions-title" style={box}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], padding: `${SPACE[14]}px ${SPACE[20]}px` }}>
        <h2 id="subscriptions-title" style={{ ...TYPE.cardTitleMobile, color: T.ink, margin: 0 }}>{`Assinaturas neste cartão · ${items.length}`}</h2>
        <span style={{ display: "flex", alignItems: "center", gap: SPACE[12] }}>
          <span style={{ ...TYPE.note, color: T.inkLight, whiteSpace: "nowrap" }}>Ordenar por</span>
          <SegmentedControl ariaLabel="Ordenar por" value={order} onChange={setOrder} options={[{ value: "year", label: "Por ano" }, { value: "next", label: "Próxima cobrança" }]} />
        </span>
      </div>
      <div data-testid="subscriptions-scroll" style={{ overflowX: "auto" }}>
        <div style={{ minWidth: MIN_WIDTH }}>
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: GRID, gap: SPACE[16], padding: `${SPACE[10]}px ${SPACE[20]}px`, background: T.bg, borderBottom: `1px solid ${T.border}`, ...head }}>
            <span>Assinatura</span><span style={{ textAlign: "right" }}>Valor</span><span>Próxima cobrança</span><span style={{ textAlign: "right" }}>Por ano</span><span>Uso pouco</span><span />
          </div>
          {items.map((item) => <Row key={item.key} item={item} currency={currency} today={today} pending={pending} onLowUsage={onLowUsage} onOpen={() => onOpen(item)} onMenu={onMenu} />)}
        </div>
      </div>
      <div data-testid="subscriptions-footer" style={{ ...TYPE.note, color: T.inkLight, padding: `${SPACE[12]}px ${SPACE[20]}px`, borderTop: `1px solid ${T.grayLight}`, background: T.surface }}>
        Só as cobradas neste cartão.{" "}
        <button type="button" onClick={onSeeAll} style={{ ...TYPE.chipLabel, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>Ver todas as recorrências</button>
        {otherAccountsCount > 0 ? ` (+${otherAccountsCount} em outras contas)` : ""}
      </div>
    </section>
  );
}
const box = { background: T.surface, border: `1px solid ${T.border}`, borderRadius: RADIUS.card, overflow: "hidden", minWidth: 0 };
