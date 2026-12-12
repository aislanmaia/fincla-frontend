import React from "react";
import { ArrowLeftRight, MoreHorizontal } from "lucide-react";

import { StatusPill } from "../../components/StatusPill.jsx";
import { Btn } from "../../components/primitives.jsx";
import { SkelBlock, SkelText } from "../../components/Skeleton.jsx";
import { CONTROL_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens";
import { MONEY_SIZES, TYPE } from "../../typography";
import { cardTitle, cycleDaysFor, purchaseTodayShort } from "../cards/model/cardLabels.js";
import { ABSENT, ddmm, fmtCents, monthName, toCents } from "../cards/model/format.js";
import { comparison, categoryList } from "../cards/model/invoiceMetrics.js";
import { cycleBar, invoiceActions, invoiceSituation } from "../cards/model/invoiceStatus.js";
import { limitState } from "../cards/model/limit.js";
import { useElementWidth } from "../cards/model/hooks/useElementWidth.js";
import { measureText, pickPillPlacement } from "./walletNameRow.js";
import { CompositionDonut, OTHERS_COLOR, OTHERS_KEY, groupTopWithOthers } from "./CompositionDonut.jsx";
import { CycleBar } from "./CycleBar.jsx";
import { Panel, SectionError } from "./HubTile.jsx";

export const INVOICE_FAILED = "Não foi possível carregar a fatura deste cartão.";
export const NO_CATEGORIES = "Sem compras nesta fatura ainda.";
export const NO_PURCHASES_IN_CYCLE = "Sem compras neste ciclo";

const NOTICE_ICON = { flex: "none", marginTop: 3 }; // tokens-ok: ícone alinhado à 1ª linha do aviso (TI.48a)
const NOTICE_LEAD = { fontWeight: 600 }; // tokens-ok: "A fatura fechou." em 600 (TI.48a)
const BIG_VALUE = { ...MONEY_SIZES.display, lineHeight: 1.05, color: T.ink }; // tokens-ok: valor grande com entrelinha 1.05 (TI.43)

const STATUS_WORD = { paid: "paga", overdue: "vencida", closed: "fechada", open: "aberta" };

/** TI.45: "venceu em 17/11" · "vence em 07/12"; paga: "paga em 28/11". Sem data, nada. */
function dueText(invoice, situation) {
  if (situation.kind === "paid") return situation.paidLabel;
  if (!invoice.dueDate) return null;
  return `${invoice.isOverdue ? "venceu" : "vence"} em ${ddmm(invoice.dueDate)}`;
}

/** TI.47: as três partes da linha do limite ("Limite:" · destaque · resto) e o link, por estado do limite (N4–N6). */
export function limitParts(card) {
  const s = limitState(card);
  const limit = fmtCents(s.limitCents, s.currency);
  switch (s.state) {
    case "ok": return { highlight: `${fmtCents(s.freeCents, s.currency)} livres`, tone: "ok", rest: `de ${limit} · conta esta fatura e as parcelas que ainda vêm`, link: null };
    case "conferir": return { highlight: "Conferir o limite", tone: "conferir", rest: `de ${limit} ·`, link: "Editar limite" };
    case "sem-limite": return { highlight: "Limite não informado", tone: "none", rest: "·", link: "Informar limite" };
    default: return { highlight: ABSENT, tone: "none", rest: null, link: null };
  }
}

/** O símbolo da moeda nunca fica numa linha e o número na outra ("R$ / 1.347,53"): espaço antes de dígito vira não separável. */
export const keepMoneyTogether = (text) => text.replace(/(\S) (?=\d)/g, "$1\u00a0");

const HIGHLIGHT = { ok: T.ink, conferir: T.amberInk, none: T.inkLight };
const COMPARISON_TONE = { up: T.amberDeep, down: T.greenDeep, neutral: T.inkMid };

function ActionRow({ children }) {
  return <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap", justifyContent: "flex-end" }}>{children}</div>;
}

const fontOf = (t) => `${t.fontWeight} ${t.fontSize}px ${t.fontFamily}`;
const PILL_PAD_X = 20; // tokens-ok: 10 + 10 do PILL_PAD da etiqueta
const MEASURE_SAFETY = 3; // folga: a fonte pode ainda não ter carregado quando o canvas mede

/**
 * Texto do cabeçalho do celular: "{cartão}" pequeno, "Fatura de {mês}" inteiro (nunca reticências) e a etiqueta de situação, ao lado do título
 * se couber na linha, senão na própria linha logo abaixo, alinhada à esquerda (`pickPillPlacement`).
 */
function InvoiceHeadText({ cardName, title, situation }) {
  const [ref, rowW] = useElementWidth();
  const gap = SPACE[10];
  const pill = situation ? <StatusPill status={situation.kind} label={situation.label} /> : null;
  const place = rowW == null || !situation?.label ? "beside" : pickPillPlacement({
    rowW, gap,
    titleW: measureText(title, fontOf(TYPE.sheetTitle)) + MEASURE_SAFETY,
    pillW: measureText(situation.label, fontOf(TYPE.stateTag)) + PILL_PAD_X + MEASURE_SAFETY,
  });
  return (
    <span ref={ref} data-pill-place={pill ? place : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", flex: 1, minWidth: 0, gap: SPACE[2] }}>
      {cardName ? <span style={{ ...TYPE.rowMeta, color: T.inkLight, whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>{cardName}</span> : null}
      <span style={{ display: "flex", alignItems: "center", width: "100%", gap }}>
        <h2 style={{ ...TYPE.sheetTitle, margin: 0, color: T.ink, whiteSpace: "nowrap", flex: "none" }}>{title}</h2>
        {place === "beside" ? <span style={{ marginLeft: "auto", flex: "none" }}>{pill}</span> : null}
      </span>
      {place === "below" ? pill : null}
    </span>
  );
}

/**
 * Linha tocável da entrada na fatura (sem sublinhado; fundo leve no hover/pressionado como `ListRow`; "›" à direita; alvo de 44).
 * `compact` (computador): só o nome, com "›" discreto. `disabled` (sem fatura em foco): a linha não é botão.
 */
function InvoiceEntry({ children, label, onPress, disabled = false, compact = false }) {
  const [hover, setHover] = React.useState(false);
  const base = { display: "flex", alignItems: "center", gap: SPACE[10], minWidth: 0, flex: 1, minHeight: compact ? TOUCH_TARGET : 48, /* tokens-ok: cabeçalho de dois andares do celular, 48 (prancha 04/12) */ boxSizing: "border-box", border: "none", textAlign: "left", color: T.ink, textDecoration: "none", ...(compact ? { padding: 0, background: "transparent" } : { padding: `0 ${SPACE[4]}px`, margin: `0 -${SPACE[4]}px`, borderRadius: RADIUS.control }) };
  if (disabled) return <div style={base}>{children}</div>;
  return (
    <button type="button" aria-label={label} onClick={onPress}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onPointerDown={(e) => { e.currentTarget.style.opacity = "0.82"; }} onPointerUp={(e) => { e.currentTarget.style.opacity = "1"; }}
      onPointerCancel={(e) => { e.currentTarget.style.opacity = "1"; }} onPointerLeave={(e) => { e.currentTarget.style.opacity = "1"; }}
      style={{ ...base, background: hover && !compact ? T.surfaceHov : "transparent", cursor: "pointer", touchAction: "manipulation" }}>
      {children}
      <span aria-hidden="true" style={{ marginLeft: "auto", flex: "none", color: compact ? T.inkGhost : T.inkFaint, fontSize: compact ? 14 : 18, lineHeight: 1 }}>›</span>{/* tokens-ok: "›" da linha tocável (como o do AJ.01) */}
    </button>
  );
}

/**
 * Fatura do cartão em foco (TI.39–TI.55; TI.56/TI.57 no celular). `view` = `{ invoice, raw, lastReconciliation }` (de `useCardInvoice`
 * com métricas); `state`: `loading` (esqueleto de mesma altura, limite e ações escondidos), `error` ("Não foi possível carregar a fatura
 * deste cartão." + "Tentar de novo", T144), `ready`. `canReconcile` é o papel que pode conferir (D23). As chamadas de ação vêm do pai:
 * quem abre janela (`onMarkPaid`, `onReconcile`) liga ao `useCardActions()`.
 */
export function FocusedInvoiceCard({
  state, card, view, today, isMobile = false, canReconcile = false,
  onMarkPaid, onReconcile, onSeeDifference, onSeeStatement, onLaunch, onViewInvoice, onSettings, onEditLimit, onAnalysis, onRetry,
}) {
  const [activeKey, setActiveKey] = React.useState(null);
  const [othersOpen, setOthersOpen] = React.useState(false);
  // Sem cartão ainda (a lista está carregando): só o esqueleto, com borda neutra (Owner 04/12).
  const color = card?.color ?? (card ? T.categoryNeutral : T.border);
  const name = card ? cardTitle(card) : "Principal ••4821";
  const shell = { borderTop: `4px solid ${color}`, gap: isMobile ? SPACE[8] : SPACE[16], ...(isMobile ? { padding: `${SPACE[4]}px ${SPACE[16]}px ${SPACE[14]}px` } : null) }; // prancha 04/12: pad 4 16 14 no celular
  const settingsButton = !card ? null : (
    <Btn variant="secondary" aria-label={`Ajustes do cartão ${card.description ?? name}`} aria-haspopup="menu" onClick={(e) => onSettings?.(card, e.currentTarget)} style={{ width: isMobile ? TOUCH_TARGET : CONTROL_H.md, height: isMobile ? TOUCH_TARGET : CONTROL_H.md, padding: 0, borderRadius: RADIUS.control }}>
      <MoreHorizontal size={18} aria-hidden="true" />
    </Btn>
  );

  if (state === "loading") {
    return (
      <Panel data-block="focused" aria-label="Fatura do cartão em foco" style={shell}>
        <SkelText sample={name} style={{ ...TYPE.drawerTitle }} />
        <SkelBlock height={26} width={160} radius={999} />
        <SkelText sample="R$ 3.119,19" style={{ ...MONEY_SIZES.display }} />
        <SkelBlock height={8} radius={999} />
      </Panel>
    );
  }
  if (state === "error" || !view) {
    return (
      <Panel data-block="focused" aria-label="Fatura do cartão em foco" style={shell}>
        <SectionError message={INVOICE_FAILED} onRetry={onRetry} />
      </Panel>
    );
  }

  const { invoice, raw, lastReconciliation } = view;
  const swatch = <span aria-hidden="true" style={{ width: SIZE.swatchLg, height: SIZE.swatchLg, borderRadius: RADIUS.swatch, background: color, flex: "none" }} />;
  const headTitle = (txt) => <h2 style={{ ...(isMobile ? TYPE.cardTitleMobile : TYPE.drawerTitle), margin: 0, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{txt}</h2>;
  // Celular: o cabeçalho inteiro é uma linha tocável (44) com "›" que abre a fatura em foco; o "⋯" mora no topo da tela.
  // Computador: o nome do cartão abre a fatura (com "›" discreto) e o "⋯" abre "Ajustes do cartão".
  // Celular (hierarquia aprovada 04/12): dois andares — cartão pequeno em cima, "Fatura de {mês}" embaixo — e à direita a etiqueta e o "›".
  const situationNow = invoice ? invoiceSituation(invoice, today) : null;
  const header = isMobile ? (
    <InvoiceEntry label={`Abrir a fatura de ${invoice ? monthName(invoice.month) : name}`} disabled={!invoice} onPress={() => invoice && onViewInvoice?.(card, invoice)}>
      <InvoiceHeadText cardName={invoice ? name : null} title={invoice ? `Fatura de ${monthName(invoice.month)}` : name} situation={situationNow} />
    </InvoiceEntry>
  ) : (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], minWidth: 0 }}>
      <InvoiceEntry label={`Abrir a fatura de ${name}`} disabled={!invoice} onPress={() => invoice && onViewInvoice?.(card, invoice)} compact>
        {swatch}{headTitle(name)}
      </InvoiceEntry>
      {settingsButton}
    </div>
  );

  // Sem fatura em foco (aberta sem lançamento): "Sem compras neste ciclo", sem valor nem ações.
  if (!invoice) {
    return (
      <Panel data-block="focused" aria-label="Fatura do cartão em foco" style={shell}>
        {header}
        <StatusPill status="empty" label={NO_PURCHASES_IN_CYCLE} />
      </Panel>
    );
  }

  const situation = invoiceSituation(invoice, today);
  const days = cycleDaysFor(card, invoice);
  const cycleLine = [days.closingDay ? `fecha dia ${days.closingDay}` : null, days.dueDay ? `vence dia ${days.dueDay}` : null, purchaseTodayShort(card, { invoice: invoice.status === "open" ? invoice : null, today })].filter(Boolean).join(" · ");
  const actions = invoiceActions({ invoice, today, role: canReconcile ? "owner" : null, archived: Boolean(card.archived_at), lastReconciliation, surface: "home", isMobile });
  const cmp = comparison({ totalCents: invoice.totalCents, previousCents: toCents(raw?.previous_month_total), changePct: raw?.month_over_month_change, year: invoice.year, month: invoice.month, currency: invoice.currency });
  const lp = limitParts(card);
  const pace = raw?.spending_pace ? { cycleStart: raw.spending_pace.cycle_start, cycleEnd: raw.spending_pace.cycle_end } : null;
  const bar = cycleBar(invoice, pace, today);
  const categories = categoryList(raw?.category_breakdown ?? []);
  const showValue = situation.kind !== "empty";
  const valueText = showValue ? fmtCents(invoice.totalCents, invoice.currency) : null;
  const seal = actions.seal;
  const importId = lastReconciliation?.import_id ?? null;
  const sealButton = seal ? (
    <span style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: `${SPACE[2]}px ${SPACE[8]}px` }}>
      <button type="button" onClick={() => seal.clickable && onReconcile?.(card, invoice)} style={{ ...TYPE.chipValue, minHeight: 28, padding: 0, border: "none", background: "transparent", textAlign: "left", color: seal.tone === "green" ? T.greenDeep : seal.tone === "amber" ? T.amberDeep : T.inkMid, cursor: seal.clickable ? "pointer" : "default" }}>
        {seal.text}
      </button>
      {seal.actionLabel && importId ? <button type="button" onClick={() => onSeeDifference?.(card, importId)} style={{ ...TYPE.link, minHeight: isMobile ? TOUCH_TARGET : undefined, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>{seal.actionLabel}</button> : null}
    </span>
  ) : null;

  const notice = actions.notice ? (
    <div style={{ ...TYPE.support, display: "flex", alignItems: "flex-start", gap: SPACE[10], padding: `${SPACE[10]}px ${SPACE[12]}px`, background: T.blueLight, color: T.blueDeep, borderRadius: RADIUS.chip, lineHeight: 1.45 }}> {/* tokens-ok: aviso "A fatura fechou" lh 1.45 (TI.48a) */}
      <ArrowLeftRight size={isMobile ? 16 : 13} aria-hidden="true" style={NOTICE_ICON} />
      <span><b style={NOTICE_LEAD}>A fatura fechou.</b> Concilie com a fatura do banco antes de pagar.</span>
    </div>
  ) : null;
  const conferirButton = actions.conferir?.kind === "button" ? <Btn variant="secondary" size="lg" onClick={() => onReconcile?.(card, invoice)}>{actions.conferir.label}</Btn> : null;
  const markPaid = actions.markPaid ? <Btn variant="dark" size="lg" onClick={() => onMarkPaid?.(card, invoice)}>Marcar como paga</Btn> : null;
  const conferirLink = actions.conferir?.kind === "link" ? (
    <button type="button" onClick={() => onReconcile?.(card, invoice)} style={{ ...TYPE.link, minHeight: isMobile ? TOUCH_TARGET : 36, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>{actions.conferir.label}</button>
  ) : null;

  const comparisonLine = cmp ? <span style={{ ...TYPE.chipValue, color: COMPARISON_TONE[cmp.tone] ?? T.inkMid }}>{keepMoneyTogether(cmp.text)}</span> : null;
  const limitLine = (
    <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>
      <span style={{ ...TYPE.support, color: T.inkMid }}>Limite:</span>{" "}
      <b style={{ ...TYPE.chipValue, color: HIGHLIGHT[lp.tone] }}>{lp.highlight}</b>
      {lp.rest ? ` ${lp.rest}` : ""}
      {lp.link ? <>{" "}<button type="button" onClick={() => onEditLimit?.(card)} style={{ ...TYPE.link, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer" }}>{lp.link}</button></> : null}
    </span>
  );

  const { groups, sum } = groupTopWithOthers(categories, 3);
  const row = (c, { nested = false } = {}) => {
    const isActive = activeKey === c.key;
    const isOthers = c.key === OTHERS_KEY;
    const Tag = isOthers ? "button" : "div";
    return (
      <Tag
        key={c.key}
        type={isOthers ? "button" : undefined}
        data-testid={nested ? "composition-member" : "composition-row"}
        data-active={isActive ? "true" : "false"}
        aria-expanded={isOthers ? othersOpen : undefined}
        onMouseEnter={() => setActiveKey(nested ? OTHERS_KEY : c.key)}
        onMouseLeave={() => setActiveKey(null)}
        onFocus={() => setActiveKey(nested ? OTHERS_KEY : c.key)}
        onBlur={() => setActiveKey(null)}
        onClick={isOthers ? () => setOthersOpen((v) => !v) : undefined}
        style={{ display: "grid", gridTemplateColumns: "10px minmax(0,1fr) auto 40px", alignItems: "center", gap: SPACE[8], minHeight: 32, width: "100%", boxSizing: "border-box", padding: 0, paddingLeft: nested ? SPACE[16] : 0, border: "none", borderTop: `1px solid ${T.grayLight}`, background: isActive ? T.bg : "transparent", textAlign: "left", font: "inherit", cursor: isOthers ? "pointer" : "default", opacity: activeKey && !isActive && !(nested && activeKey === OTHERS_KEY) ? 0.5 : 1, transition: "background 120ms ease, opacity 160ms ease" }}> {/* tokens-ok: linha de categoria mín. 32 (TI.55) */}
        <span aria-hidden="true" style={{ width: SIZE.swatchMd, height: SIZE.swatchMd, borderRadius: RADIUS.swatch, background: nested ? OTHERS_COLOR : c.color }} />
        <span style={{ ...TYPE.support, color: T.ink, fontWeight: isActive ? 700 : undefined, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}{isOthers ? (othersOpen ? " ▴" : " ▾") : ""}</span>
        <span style={{ ...TYPE.chipValue, color: T.ink }}>{fmtCents(c.totalCents, invoice.currency)}</span>
        <span style={{ ...TYPE.rowMeta, color: T.inkLight, textAlign: "right" }}>{c.percent == null ? ABSENT : `${c.percent}%`}</span>
      </Tag>
    );
  };
  const composition = (
    <div style={{ display: "flex", alignItems: "flex-start", gap: SPACE[24], borderTop: `1px solid ${T.grayLight}`, paddingTop: SPACE[12] }}>
      <CompositionDonut groups={groups} sum={sum} centerText={valueText ?? ABSENT} activeKey={activeKey} onActiveChange={setActiveKey}
        onSliceClick={(key) => key === OTHERS_KEY && setOthersOpen((v) => !v)} fmt={(cents) => fmtCents(cents, invoice.currency)} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[12] }}>
          <b style={{ ...TYPE.drawerSubtitle, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Fatura de {monthName(invoice.month)} ({STATUS_WORD[situation.kind] ?? "aberta"})</b>
          <button type="button" onClick={() => onAnalysis?.(card, invoice)} style={{ ...TYPE.link, padding: 0, border: "none", background: "transparent", color: T.blue, cursor: "pointer", whiteSpace: "nowrap" }}>Abrir análise da fatura →</button>
        </div>
        {groups.length === 0 ? <span style={{ ...TYPE.rowText, color: T.inkLight, paddingTop: SPACE[8] }}>{NO_CATEGORIES}</span> : groups.map((g) => (
          <React.Fragment key={g.key}>
            {row(g)}
            {g.members && othersOpen ? g.members.map((m) => row(m, { nested: true })) : null}
          </React.Fragment>
        ))}
      </div>
    </div>
  );

  if (isMobile) {
    const due = showValue ? dueText(invoice, situation) : null;
    return (
      <Panel data-block="focused" aria-label="Fatura do cartão em foco" style={shell}>
        {header}
        {showValue ? (
          <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE[10], rowGap: SPACE[2] }}>
            <span style={{ ...MONEY_SIZES.metric, color: T.ink }}>{valueText}</span>
            {due ? <span style={{ ...TYPE.support, color: T.inkMid }}>{due}</span> : null}
          </div>
        ) : null}
        {comparisonLine}
        {limitLine}
        {notice}
        {sealButton}
        {conferirButton || markPaid ? <div style={{ display: "grid", gridTemplateColumns: conferirButton && markPaid ? "1fr 1fr" : "1fr", gap: SPACE[8] }}>{conferirButton}{markPaid}</div> : null}
        {conferirLink}
      </Panel>
    );
  }

  return (
    <Panel data-block="focused" aria-label="Fatura do cartão em foco" style={shell}>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        {header}
        <span style={{ ...TYPE.rowMeta, color: T.inkLight, whiteSpace: "nowrap" }}>{cycleLine}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4], alignItems: "flex-start" }}>
        <StatusPill status={situation.kind} label={situation.label} />
        <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>Fatura de {monthName(invoice.month)}</span>
        {showValue ? <span style={BIG_VALUE}>{valueText}</span> : null}
        {showValue && dueText(invoice, situation) ? <span style={{ ...TYPE.rowText, color: T.inkMid }}>{dueText(invoice, situation)}</span> : null}
        {comparisonLine}
        {limitLine}
      </div>
      {notice}
      {sealButton}
      {conferirButton || markPaid ? <ActionRow>{conferirButton}{markPaid}</ActionRow> : null}
      <CycleBar bar={bar} color={color} />
      <div style={{ display: "flex", gap: SPACE[8], flexWrap: "wrap", alignItems: "center" }}>
        <Btn variant="secondary" size="sm" onClick={() => onSeeStatement?.(card, invoice)}>Ver extrato</Btn>
        <Btn variant="secondary" size="sm" onClick={() => onLaunch?.(card)}>+ Lançar compra</Btn>
        {conferirLink}
      </div>
      {composition}
    </Panel>
  );
}
