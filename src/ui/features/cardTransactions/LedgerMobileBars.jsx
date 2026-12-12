import { useState } from "react";
import { Search, X } from "lucide-react";

import { BottomSheet } from "../../components/BottomSheet.jsx";
import { CategoryPill } from "../../components/CategoryPill.jsx";
import { Checkbox } from "../../components/Checkbox.jsx";
import { ListRow, RowGroup } from "../../components/RowGroup.jsx";
import { SkelBlock } from "../../components/Skeleton.jsx";
import { SwipeRow } from "../../components/SwipeRow.jsx";
import { pickCategoryTagFromApiTransaction } from "../../data/transactionsAdapter.js";
import { formatMoneyAbs } from "../../money/formatMoney.js";
import { useSwipeActions } from "../transactions/useSwipeActions.js";
import { CONTROL_H, RADIUS, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { SectionError } from "../dashboard/SectionError.jsx";
import { SummaryDonut } from "./CardTransactionsSummary.jsx";
import { fmtCents, plural } from "../cards/model/format.js";
import { categoryShares, countText, dayText, filtersChipLabel, groupSubtotal, installmentOf, mobileRowMeta, purchaseDate, recorteSentence, rowCurrency } from "./ledgerModel.js";

// Foco (anel 2px T.blue) só por teclado e pressionado .82, desenhados no VISUAL (convenção da SPEC §2).
const focusVisible = (el) => { try { return el.matches(":focus-visible"); } catch { return true; } };
const ringOn = (el, offset = "2px") => { if (el) { el.style.outline = `2px solid ${T.blue}`; el.style.outlineOffset = offset; } };
const ringOff = (el) => { if (el) { el.style.outline = ""; el.style.outlineOffset = ""; } };
const press = (el, on) => { if (el) el.style.opacity = on ? "0.82" : "1"; };
const pressable = {
  onPointerDown: (e) => press(e.currentTarget, true), onPointerUp: (e) => press(e.currentTarget, false), onPointerCancel: (e) => press(e.currentTarget, false), onPointerLeave: (e) => press(e.currentTarget, false),
  onFocus: (e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget); }, onBlur: (e) => ringOff(e.currentTarget),
};

const SHELL_PAD = 14; // tokens-ok: o shell do celular recua 14 de cada lado (mainScroll.js); a lista sangra esse recuo
const SIDE = 16; // tokens-ok: a página do celular tem 16 de margem; grupos e linhas sangram essa margem (EC.08)
const ROW_MIN = 64; // tokens-ok: EC.09 a linha tem no mínimo 64
const GROUP_MIN = 36; // tokens-ok: EC.08 o grupo tem no mínimo 36
const BARS_AREA = 104; // tokens-ok: EC.15 área das barras 104
const BAR_W_MAX = 40; // tokens-ok: EC.15 "máx. 40" = LARGURA máxima da barra (decisão T06 r2)
const BAR_H_MAX = 70; // tokens-ok: EC.15 altura da barra mais alta na prancha (área 104 menos rótulo, gap e respiro)
const BAR_MIN_ACTIVE = 6; // tokens-ok: EX.17 semana em curso, 6 de altura
const SHEET_H = "590px"; // tokens-ok: EC.11 a folha do resumo tem 590 de altura

// ---------------------------------------------------------------------------------------------------------------------
// Busca, resumo e chips
// ---------------------------------------------------------------------------------------------------------------------

/** EC.04: busca de largura toda, 44, lupa 16; 16 px no texto (sem zoom do iOS); com texto, "✕" ("Limpar busca"). */
export function LedgerSearchField({ value, onChange, inputRef }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: SPACE[8], width: "100%", height: CONTROL_H.lg, padding: `0 ${SPACE[12]}px`, border: `1px solid ${T.border}`, borderRadius: RADIUS.control, background: T.surface, boxSizing: "border-box", minWidth: 0 }}>
      <Search size={16} color={T.inkGhost} aria-hidden="true" style={{ flex: "none" }} />
      <input ref={inputRef} type="text" enterKeyHint="search" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Buscar no extrato…" aria-label="Buscar no extrato"
        style={{ ...TYPE.inputMobile, flex: 1, minWidth: 0, height: "100%", border: 0, outline: 0, background: "transparent", color: T.ink, padding: 0 }} />
      {value ? (
        <button type="button" aria-label="Limpar busca" onClick={() => { onChange(""); inputRef?.current?.focus(); }}
          style={{ flex: "none", width: TOUCH_TARGET, height: TOUCH_TARGET, margin: `0 -${SPACE[12]}px 0 0`, border: 0, background: "transparent", color: T.inkGhost, display: "grid", placeItems: "center", cursor: "pointer" }}>
          <X size={16} aria-hidden="true" />
        </button>
      ) : null}
    </label>
  );
}

const totalOf = (summary) => {
  const rows = (summary?.by_currency ?? []).filter((row) => row?.currency && row.amount != null && row.amount !== "" && Number.isFinite(Number(row.amount)));
  return rows.length === 0 ? "—" : rows.map((row) => formatMoneyAbs(row.amount, row.currency)).join(" + "); // uma entrada por moeda; nunca soma moedas
};

/** EC.03: "Resumo do recorte · R$ {valor} · {n} lançamentos" + "abrir ›"; com filtro mostra o recorte. Mínimo 44, sem fundo nem borda. */
export function LedgerSummaryRow({ summary, onOpen }) {
  const count = summary ? countText(summary.total_transactions) : null;
  return (
    <button type="button" onClick={onOpen} {...pressable} style={{ ...TYPE.support, display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], width: "100%", minHeight: TOUCH_TARGET, padding: 0, border: 0, background: "transparent", color: T.ink, textAlign: "left", cursor: "pointer" }}>
      <span style={{ minWidth: 0 }}>
        Resumo do recorte{summary ? <> · <b style={{ ...TYPE.chipValue }}>{totalOf(summary)}</b> · {count}</> : null}
      </span>
      <span style={{ ...TYPE.link, flex: "none", color: T.blue }}>abrir ›</span>
    </button>
  );
}

/** EC.04a/EC.05: chip de ferramenta (visível 32, alvo 44, borda `T.borderHov`); `aria-haspopup` quando abre algo. */
export function LedgerChip({ label, onClick, expanded, haspopup, forwardedRef }) {
  const side = (TOUCH_TARGET - CONTROL_H.xs) / 2;
  return (
    <button ref={forwardedRef} type="button" aria-haspopup={haspopup} aria-expanded={expanded} onClick={onClick}
      onPointerDown={(e) => press(e.currentTarget.firstChild, true)} onPointerUp={(e) => press(e.currentTarget.firstChild, false)} onPointerCancel={(e) => press(e.currentTarget.firstChild, false)} onPointerLeave={(e) => press(e.currentTarget.firstChild, false)}
      onFocus={(e) => { if (focusVisible(e.currentTarget)) ringOn(e.currentTarget.firstChild); }} onBlur={(e) => ringOff(e.currentTarget.firstChild)}
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", height: TOUCH_TARGET, minHeight: TOUCH_TARGET, minWidth: TOUCH_TARGET, margin: `${-side}px`, padding: `0 ${side}px`, border: 0, background: "transparent", cursor: "pointer", outline: "none" }}>
      <span style={{ ...TYPE.chipLabel, display: "inline-flex", alignItems: "center", gap: SPACE[6], height: CONTROL_H.xs, padding: `0 ${SPACE[12]}px`, border: `1px solid ${T.borderHov}`, borderRadius: RADIUS.pill, background: T.surface, color: T.ink, whiteSpace: "nowrap", boxSizing: "border-box" }}>
        {label === "Filtros" || String(label).startsWith("Filtros") ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v5l-4 2v-7z" /></svg> : null}
        {label}
      </span>
    </button>
  );
}

/** Quando o modo Selecionar está ligado e nada foi marcado o topo ainda não vira "Cancelar · N · Concluir": este botão sai do modo. */
export function LedgerSelectingBar({ onCancel }) {
  return (
    <div style={{ display: "flex", alignItems: "center", minHeight: TOUCH_TARGET }}>
      <button type="button" onClick={onCancel} {...pressable} style={{ ...TYPE.navAction, minHeight: TOUCH_TARGET, minWidth: TOUCH_TARGET, padding: 0, border: 0, background: "transparent", color: T.ink, cursor: "pointer" }}>Cancelar</button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Lista: grupos e linhas (EC.08–EC.10, EC.18–EC.19)
// ---------------------------------------------------------------------------------------------------------------------

/** Cabeçalho de grupo (EC.08): só texto (mín. 36); recolher e expandir os dias é pela folha "Exibição". */
function GroupHeader({ label, valueText, strong = false, testId }) {
  const content = (<><span>{label}</span><b style={{ marginLeft: "auto", color: T.ink, ...(strong ? { fontWeight: 700 } : {}) }}>{valueText}</b></>); // tokens-ok: EC.08 valor do grupo 11/700
  const style = { ...(strong ? TYPE.captionStrong : TYPE.caption), display: "flex", alignItems: "center", gap: SPACE[8], width: "100%", minHeight: GROUP_MIN, padding: `0 ${SIDE}px`, boxSizing: "border-box", background: T.bg, border: "none", borderBottom: `1px solid ${T.border}`, color: strong ? T.inkMid : T.inkLight, textAlign: "left" };
  return <div data-testid={testId} style={style}>{content}</div>;
}

const subtotalText = (rows, cardCurrency) => {
  const sub = groupSubtotal(rows, cardCurrency);
  return sub ? fmtCents(Math.round(sub.amount * 100), sub.currency) : "—";
};

function moneyText(row, cardCurrency) {
  const text = formatMoneyAbs(row.value, rowCurrency(row, cardCurrency));
  return text == null ? "—" : `${row.type === "refund" ? "+" : "−"}${text}`;
}

function MobileRow({ row, cardCurrency, selecting, selected, open, highlighted, movedMonth, showInvoice, swipe, onToggle, onOpen, onEdit, onDelete, rowRef }) {
  const tag = pickCategoryTagFromApiTransaction(row);
  const category = tag?.custom_name || tag?.label || tag?.name || row.category || null;
  const on = selected || open || highlighted;
  const body = (
    <>
      <span style={{ ...TYPE.rowName, color: T.ink, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.description}</span>
      <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: SPACE[6], minWidth: 0 }}>
        {category ? <CategoryPill name={category} color={tag?.color ?? null} /> : null}
        <span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{mobileRowMeta(row, { showInvoice, movedMonth })}</span>
      </span>
    </>
  );
  const money = <span style={{ ...MONEY_SIZES.row, color: row.type === "refund" ? T.greenDeep : T.ink, whiteSpace: "nowrap", flex: "none" }}>{moneyText(row, cardCurrency)}</span>;
  const frame = { display: "flex", alignItems: "center", gap: SPACE[8], minHeight: ROW_MIN, padding: `0 ${SIDE}px`, boxSizing: "border-box", borderBottom: `1px solid ${T.border}`, background: on ? T.blueLight : T.surface, width: "100%" };
  if (selecting) {
    return (
      <div ref={rowRef} role="listitem" data-testid="ledger-row-m" data-row-id={row.id} onClick={() => onToggle(row.id)} style={{ ...frame, cursor: "pointer" }}>
        <span onClick={(e) => e.stopPropagation()} style={{ flex: "none" }}><Checkbox size={22} checked={selected} ariaLabel={`Selecionar ${row.description}`} onChange={() => onToggle(row.id)} /></span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[4], padding: `${SPACE[6]}px 0` }}>{body}</span>
        {money}
      </div>
    );
  }
  return (
    <SwipeRow swipe={swipe} rowId={String(row.id)} actions={[{ label: "Editar", onRun: () => onEdit(row) }, { label: "Excluir", tone: "danger", onRun: () => onDelete(row) }]}>
      <div ref={rowRef} role="listitem" data-testid="ledger-row-m" data-row-id={row.id} data-highlighted={highlighted ? "true" : undefined} style={frame}>
        <button type="button" aria-label={`Abrir ${row.description}`} onClick={() => onOpen(row)} {...pressable}
          style={{ flex: 1, minWidth: 0, minHeight: ROW_MIN, display: "flex", alignItems: "center", gap: SPACE[8], padding: 0, border: 0, background: "transparent", color: T.ink, textAlign: "left", cursor: "pointer", font: "inherit" }}>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[4], padding: `${SPACE[6]}px 0` }}>{body}</span>
          {money}
          <span aria-hidden="true" style={{ flex: "none", fontSize: 18, lineHeight: 1, color: T.inkFaint }}>›</span> {/* tokens-ok: › de 18 (EC.09) */}
        </button>
      </div>
    </SwipeRow>
  );
}

/**
 * EC.08–EC.10, EC.18–EC.19: a lista do celular. Sangra a margem da página; parcelas primeiro, depois os dias (mais recente primeiro).
 * Fora do modo Selecionar cada linha desliza ("Editar" · "Excluir", também por teclado) e abre o painel; no modo, a linha inteira marca.
 * Estados (§5): esqueleto, "Nenhum lançamento neste recorte.", erro com "Tentar de novo". Quem escreve é a aba (via `CardActionsHost`).
 */
export function LedgerMobileList({ status, retry, rows, total, cardCurrency, sections, collapsedKeys, selecting, selected, onToggleRow, movedByRow, showInvoice, openId, highlightId, onOpen, onEdit, onDelete, hasMore, loadingMore, onMore }) {
  const swipe = useSwipeActions();
  const renderRow = (row) => (
    <MobileRow key={row.id} row={row} cardCurrency={cardCurrency} selecting={selecting} selected={selected.includes(row.id)} open={openId === row.id} highlighted={highlightId != null && String(highlightId) === String(row.id)}
      movedMonth={movedByRow?.[row.id] ?? null} showInvoice={showInvoice} swipe={swipe} onToggle={onToggleRow} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />
  );
  let body;
  if (status === "error") body = <div style={{ padding: SIDE }}><SectionError text="Não foi possível carregar os lançamentos." onRetry={retry} /></div>;
  else if (status !== "ready") body = <div data-testid="ledger-skeleton" style={{ display: "flex", flexDirection: "column", gap: SPACE[8], padding: SIDE }}>{[0, 1, 2, 3, 4, 5].map((i) => <SkelBlock key={i} height={ROW_MIN} />)}</div>;
  else if (rows.length === 0) body = <p style={{ ...TYPE.support, color: T.inkMid, margin: 0, padding: SIDE }}>Nenhum lançamento neste recorte.</p>;
  else {
    body = (
      <div role="list">
        {sections.parcels.length > 0 ? (
          <>
            <GroupHeader testId="parcels-group-m" strong label={`Parcelas desta fatura · ${sections.parcels.length}`} valueText={subtotalText(sections.parcels, cardCurrency)} />
            {sections.parcels.map(renderRow)}
          </>
        ) : null}
        {sections.days
          ? sections.days.map((day) => {
              const collapsed = collapsedKeys.has(day.key);
              return (
                <div key={day.key}>
                  <GroupHeader testId="day-group-m" label={`${dayText(day.key)} · ${plural(day.rows.length, "item", "itens")}`} valueText={subtotalText(day.rows, cardCurrency)} />
                  {collapsed ? null : day.rows.map(renderRow)}
                </div>
              );
            })
          : sections.rest.map(renderRow)}
      </div>
    );
  }
  return (
    <section aria-label="Lançamentos do cartão" style={{ margin: `0 -${SHELL_PAD}px`, background: T.surface, minWidth: 0, borderTop: `1px solid ${T.border}` }}>
      {body}
      {status === "ready" && rows.length > 0 ? (
        <div style={{ ...TYPE.caption, color: T.inkLight, display: "flex", flexWrap: "wrap", alignItems: "center", gap: SPACE[12], padding: `${SPACE[8]}px ${SIDE}px` }}>
          <span data-testid="ledger-footer-count">{total == null ? plural(rows.length, "lançamento carregado", "lançamentos carregados") : `${rows.length} de ${plural(total, "lançamento", "lançamentos")}`}</span>
          {!hasMore && total != null && rows.length >= total ? <span>Você viu todos os {total} lançamentos</span> : null}
          {hasMore ? <button type="button" disabled={loadingMore} onClick={onMore} style={{ ...TYPE.caption, minHeight: TOUCH_TARGET, border: "none", background: "none", color: T.blue, cursor: "pointer", padding: 0 }}>{loadingMore ? "Carregando…" : "Carregar mais"}</button> : null}
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Folhas: resumo (EC.11–EC.15) e filtros (EC.04a)
// ---------------------------------------------------------------------------------------------------------------------

function WeekBars({ model, withCategory, onPick }) {
  if (model.empty) return <p style={{ ...TYPE.support, color: T.inkMid, margin: 0, padding: `0 ${SPACE[14]}px ${SPACE[10]}px` }}>Nenhuma compra no ciclo.</p>;
  return (
    <div role="group" aria-label="Saídas por semana da fatura" style={{ display: "flex", alignItems: "flex-end", gap: SPACE[10], height: BARS_AREA, padding: `0 ${SPACE[14]}px ${SPACE[10]}px`, boxSizing: "border-box" }}>
      {model.bars.map((bar) => {
        const total = bar.totalCents ? (bar.heightPct / 100) * BAR_H_MAX : 0;
        const part = withCategory && bar.partCents != null ? (bar.partPct / 100) * BAR_H_MAX : 0;
        const height = bar.inProgress ? Math.max(BAR_MIN_ACTIVE, total) : total;
        const [, m, d] = bar.start.split("-");
        return (
          <button key={bar.key} type="button" data-testid="week-bar-m" aria-pressed={bar.chosen} aria-label={`Semana ${bar.rangeLabel}: ${bar.valueText}`} onClick={() => onPick(bar)} {...pressable}
            style={{ flex: 1, minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: SPACE[4], padding: 0, border: 0, background: "transparent", cursor: "pointer" }}>
            <span aria-hidden="true" style={{ width: "100%", maxWidth: BAR_W_MAX, height, display: "flex", flexDirection: "column", justifyContent: "flex-end", borderRadius: RADIUS.barTopSm, overflow: "hidden", opacity: bar.faded ? 0.3 : 1 }}>
              {withCategory ? <span style={{ flex: 1, background: T.border }} /> : null}
              <span style={{ height: withCategory ? part : "100%", flex: withCategory ? "none" : 1, background: T.purple }} />
            </span>
            <span style={{ ...(bar.chosen ? TYPE.axisLabelActive : TYPE.axisLabel), color: bar.chosen ? T.ink : T.inkLight, whiteSpace: "nowrap" }}>{d}/{m}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * EC.11–EC.15: a folha "Resumo do recorte": a frase, "Por categoria" (nome · % · valor · ›) e "Saídas por semana". Tocar numa linha ou
 * barra filtra a lista (quem chama fecha a folha e avisa); a categoria/semana escolhida aparece marcada. `weeks` = modelo das barras
 * (`null` com a lista cobrindo várias faturas: o bloco some). Estados (§5): esqueleto com a altura final; erro com "Tentar de novo".
 */
export function LedgerSummarySheet({ status, retry, recorte, total, count, rows, weeks, weeksStatus, withCategory, onRetryWeeks, onToggleCategory, onPickWeek, onClose }) {
  const shares = categoryShares(rows);
  const [activeName, setActiveName] = useState(null);
  const spentCents = rows.reduce((sum, row) => sum + (row.cents ?? 0), 0);
  let body;
  if (status === "error") body = <SectionError text="Não foi possível carregar o resumo." onRetry={retry} />;
  else if (status !== "ready") body = <SkelBlock height={BARS_AREA * 2} />;
  else if (rows.length === 0 && count === 0) body = <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>Nenhum lançamento neste recorte.</p>;
  else {
    // Os blocos da coluna não encolhem (`flex: none`): quem rola é o corpo da folha, nunca um grupo recortado (a 6ª categoria saía pela metade).
    const block = { flex: "none" };
    body = (
      <>
        <p style={{ ...TYPE.note, color: T.inkLight, margin: 0, ...block }}>{/* EC.12 pede margem superior −8, mas dentro do contêiner rolável a margem negativa recorta a 1ª linha: o −8 fica de fora */}{recorteSentence({ recorte, total, count })}</p>
        {spentCents > 0 ? <div data-testid="summary-sheet-donut" style={{ ...block, display: "flex", justifyContent: "center", padding: `${SPACE[4]}px 0` }}><SummaryDonut rows={rows} total={spentCents} totalText={total} activeName={activeName} onActive={setActiveName} onToggle={onToggleCategory} /></div> : null}
        <div style={block}>
          <RowGroup title="Por categoria">
            {rows.map((row) => <ListRow key={row.name} name={row.name} value={<span style={{ display: "inline-flex", alignItems: "baseline", gap: SPACE[10] }}><span style={{ ...TYPE.rowMeta, color: T.inkLight }}>{shares[row.name]}%</span><span style={{ ...TYPE.rowText, color: row.state === "chosen" ? T.ink : T.inkLight }}>{row.valueText}</span></span>} swatchColor={row.color ?? null} chevron selected={row.state === "chosen"} onPress={() => onToggleCategory(row)} />)}
          </RowGroup>
        </div>
        {weeksStatus === "off" ? null : (
          <div style={block}>
            <RowGroup title="Saídas por semana">
              {weeksStatus === "error" ? <div style={{ padding: `0 ${SPACE[14]}px ${SPACE[10]}px` }}><SectionError text="Não foi possível carregar o resumo." onRetry={onRetryWeeks} /></div>
                : weeksStatus !== "ready" || !weeks ? <div style={{ padding: `0 ${SPACE[14]}px ${SPACE[10]}px` }}><SkelBlock height={BARS_AREA} /></div>
                : <WeekBars model={weeks} withCategory={withCategory} onPick={onPickWeek} />}
            </RowGroup>
          </div>
        )}
      </>
    );
  }
  return (
    <BottomSheet native title="Resumo do recorte" sheetHeight={SHEET_H} trapFocus onClose={onClose}>
      <div data-testid="summary-sheet-column" style={{ display: "flex", flexDirection: "column", flex: "none", gap: SPACE[12], padding: `0 0 ${SIDE}px` }}>{body}</div>
    </BottomSheet>
  );
}

const optionStyle = (chosen) => ({ ...TYPE.rowTextSheet, display: "flex", alignItems: "center", width: "100%", minHeight: TOUCH_TARGET, padding: `0 ${SPACE[14]}px`, border: 0, borderTop: `1px solid ${T.grayLight}`, background: chosen ? T.blueLight : "transparent", color: chosen ? T.blue : T.ink, textAlign: "left", cursor: "pointer" });

/** EC.04a: a folha "Filtros": o tipo de lançamento (escolha única na hora) e "Limpar {N}". */
export function LedgerFiltersSheet({ kind, kinds, clearCount, onKind, onClear, onClose }) {
  const options = [{ id: "all", label: "Tudo" }, ...kinds];
  return (
    <BottomSheet native title="Filtros" trapFocus onClose={onClose}>
      <div role="radiogroup" aria-label="Filtrar por tipo" style={{ display: "flex", flexDirection: "column", padding: `0 0 ${SIDE}px` }}>
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={(kind ?? "all") === o.id} onClick={() => onKind(o.id === "all" ? null : o.id)} {...pressable} style={optionStyle((kind ?? "all") === o.id)}>{o.label}</button>
        ))}
      </div>
      {clearCount > 0 ? <button type="button" onClick={onClear} style={{ ...TYPE.link, minHeight: TOUCH_TARGET, margin: `0 ${SIDE}px ${SIDE}px`, border: 0, background: "none", padding: 0, color: T.blue, textAlign: "left", cursor: "pointer" }}>Limpar {clearCount}</button> : null}
    </BottomSheet>
  );
}

export { filtersChipLabel };
