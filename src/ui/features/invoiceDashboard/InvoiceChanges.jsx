import { RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { fmtCents, fmtSignedCents, plural, toCents } from "../cards/model/format.js";

const ITEM_TAG = { new: "Novo", removed: "Saiu" };

/**
 * FA.31/FA.32: as linhas do bloco "Mudou desde {mês ant.}", só o que mudou, em reais. Categoria: o valor da diferença ("+R$ 430");
 * a que não teve no mês anterior leva "não teve em {mês ant.}" (T163) e a que sumiu "não teve em {mês}" com "−100%".
 * Compra de compromisso (parcela/recorrência): "Novo" · "Saiu" · "Subiu"/"Caiu". "Compras do ciclo" resume as avulsas.
 * Diferença nula não vira linha. Sem fatura anterior → `{ unavailable: true }` (T151).
 */
export function changeRows({ changes, prevName, thisName, currency }) {
  if (!changes?.previous_available) return { unavailable: true, categories: [], items: [], oneOff: null };
  const categories = (changes.categories ?? [])
    .map((c) => ({ c, delta: toCents(c.change), now: toCents(c.current_total), before: toCents(c.previous_total) }))
    .filter(({ delta }) => delta != null && delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .map(({ c, delta, now, before }) => ({
      id: c.category_id ?? null, name: c.category_name, color: c.category_color ?? null,
      note: before === 0 ? `não teve em ${prevName}` : now === 0 ? `não teve em ${thisName}` : null,
      valueText: now === 0 && before > 0 ? "−100%" : fmtSignedCents(delta, currency), up: delta > 0,
    }));
  const items = (changes.items ?? []).map((i) => {
    const delta = i.change_type === "changed_value" ? toCents(i.change_amount) : null;
    const cents = i.change_type === "removed" ? toCents(i.previous_amount) : i.change_type === "new" ? toCents(i.current_amount) : delta;
    const signed = i.change_type === "removed" ? -(cents ?? 0) : cents;
    return {
      key: `${i.change_type}:${i.series_id ?? i.description}`, description: i.description, query: i.description,
      tag: ITEM_TAG[i.change_type] ?? ((delta ?? 0) < 0 ? "Caiu" : "Subiu"),
      valueText: cents == null ? "—" : fmtSignedCents(signed, currency), up: i.change_type === "new" || (signed ?? 0) > 0,
    };
  });
  const o = changes.one_off;
  const oneOff = o ? { text: `${fmtCents(toCents(o.previous_total), currency)} → ${fmtCents(toCents(o.current_total), currency)} · ${o.previous_count} → ${plural(o.current_count, "compra", "compras")}`, previous: fmtCents(toCents(o.previous_total), currency), current: fmtCents(toCents(o.current_total), currency), counts: `${o.previous_count} → ${plural(o.current_count, "compra", "compras")}` } : null;
  return { unavailable: false, categories, items, oneOff };
}

const row = { display: "flex", alignItems: "center", gap: SPACE[10], minHeight: 36, padding: 0, background: "none", border: "none", borderTop: `1px solid ${T.grayLight}`, cursor: "pointer", textAlign: "left", width: "100%" };
const sectionTitle = { ...TYPE.kpiLabelMobile, color: T.inkLight, margin: 0 };
const chevron = <span aria-hidden="true" style={{ ...TYPE.largeTitle, fontSize: 16, color: T.inkFaint, lineHeight: 1 }}>›</span>; // tokens-ok: "›" 16 (FA.31)

/** FA.30–FA.32. Cada linha é botão: `onOpen({ categoryId })` · `onOpen({ query })` · `onOpen({})` (Compras do ciclo → Extrato desta fatura sem filtro). */
export function InvoiceChanges({ changes, prevName, thisName, currency, onOpen, compact = false, view = null }) {
  const rowS = compact ? { ...row, minHeight: TOUCH_TARGET } : row; // celular (FC.14): linha de 44
  const full = changeRows({ changes, prevName, thisName, currency });
  // Celular (FC.14d): o segmentado escolhe "Por categoria" (categorias + compras do ciclo) ou "Item a item" (séries).
  const model = view === "category" ? { ...full, items: [] } : view === "item" ? { ...full, categories: [], oneOff: null } : full;
  // Aba escolhida vazia, a outra não: aponta para a outra (texto novo, Owner).
  const otherCount = view === "category" ? full.items.length : view === "item" ? full.categories.length + (full.oneOff ? 1 : 0) : 0;
  const otherText = otherCount > 0 ? (view === "category" ? "Nada por categoria; veja Item a item." : "Nada em Item a item; veja Por categoria.") : null;
  return (
    <section data-testid="invoice-changes" aria-label={`Mudou desde ${prevName}`} style={{ display: "flex", flexDirection: "column", gap: SPACE[6], minWidth: 0 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <h2 style={compact ? sectionTitle : { ...TYPE.cardTitle, color: T.ink, margin: 0 }}>{`Mudou desde ${prevName}`}</h2>
        <span style={{ ...TYPE.note, color: T.inkLight }}>Só o que mudou, em reais</span>
      </div>
      {model.unavailable ? <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>{`Sem fatura de ${prevName} para comparar.`}</p> : (
        <>
          {model.categories.length + model.items.length === 0 && !model.oneOff ? <p style={{ ...TYPE.support, color: T.inkMid, margin: 0 }}>{otherText ?? "Sem mudanças identificadas nesta comparação."}</p> : null}
          {model.categories.map((c) => (
            <button key={`${c.id}:${c.name}`} type="button" data-testid="change-row" style={rowS} onClick={() => onOpen({ categoryId: c.id, categoryName: c.name })}>
              <span aria-hidden="true" style={{ width: SIZE.swatch, height: SIZE.swatch, borderRadius: RADIUS.swatch, background: c.color ?? T.categoryNeutral, flexShrink: 0 }} />
              <span style={{ ...TYPE.support, color: T.ink, flex: 1, minWidth: 0 }}>{c.note ? `${c.name} · ${c.note}` : c.name}</span>
              <b style={{ ...TYPE.chipValue, color: c.up ? T.redDeep : T.greenDeep }}>{c.valueText}</b>{chevron}
            </button>
          ))}
          {model.items.map((i) => (
            <button key={i.key} type="button" data-testid="change-row" style={rowS} onClick={() => onOpen({ query: i.query })}>
              <span style={{ ...TYPE.support, color: T.ink, flex: 1, minWidth: 0 }}>{i.description}</span>
              <span style={{ ...TYPE.note, color: T.inkLight }}>{i.tag}</span>
              <b style={{ ...TYPE.chipValue, color: i.up ? T.redDeep : T.greenDeep }}>{i.valueText}</b>{chevron}
            </button>
          ))}
          {model.oneOff ? (
            <button type="button" data-testid="change-row" style={rowS} onClick={() => onOpen({})}>
              <span style={{ ...TYPE.rowMeta, color: T.inkMid, flex: 1, minWidth: 0 }}>Compras do ciclo</span>
              <span style={{ ...TYPE.rowMeta, color: T.inkMid }}>{model.oneOff.previous} → <b style={{ fontWeight: 600 }}>{model.oneOff.current}</b> · {model.oneOff.counts}</span>{chevron}{/* tokens-ok: negrito do valor dentro da frase */}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
