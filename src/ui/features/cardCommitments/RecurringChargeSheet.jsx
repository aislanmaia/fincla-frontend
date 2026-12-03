import { BottomSheet } from "../../components/BottomSheet.jsx";
import { Switch } from "../../components/Switch.jsx";
import { SideDrawer } from "../../components/SideDrawer.jsx";
import { CONTROL_H, RADIUS, SIZE, SPACE, T, TOUCH_TARGET } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { Btn } from "../../components/primitives.jsx";
import { BADGE_PAD } from "./CommitmentsCard.jsx";
import { compareInvoice, ddmm, fmtCents, fmtPercent1, monthName, monthShort, toCents } from "../cards/model/format.js";

const sameInvoice = (a, b) => Boolean(a && b) && a.year === b.year && a.month === b.month;
const monthsSince = (first, today) => {
  const f = /^(\d{4})-(\d{2})/.exec(first ?? "");
  const t = /^(\d{4})-(\d{2})/.exec(today ?? "");
  return f && t ? (Number(t[1]) * 12 + Number(t[2])) - (Number(f[1]) * 12 + Number(f[2])) : null;
};

/** Pure (CC.36): subtítulo "Todo mês, dia 5 · há 10 meses, desde jan/26 · Lazer". */
export function chargeSubtitle(item, today) {
  const date = item.next_charge?.date ?? item.history?.[0]?.date ?? null;
  const cadence = item.cadence === "annual" ? `Anual, ${date ? ddmm(date) : "—"}` : `Todo mês, dia ${date ? Number(date.slice(8, 10)) : "—"}`;
  const n = monthsSince(item.first_charge_date, today);
  const first = /^(\d{4})-(\d{2})/.exec(item.first_charge_date ?? "");
  const since = n != null && first ? `há ${n} ${n === 1 ? "mês" : "meses"}, desde ${monthShort(Number(first[2]))}/${first[1].slice(2)}` : null;
  return [cadence, since, item.category?.name ?? null].filter(Boolean).join(" · ");
}

/** Pure: a caixa de aumento (N56): só enquanto o aumento é da fatura mais recente com cobrança. */
export function increaseNote(item, currency) {
  const prev = toCents(item.previous_amount);
  const cur = toCents(item.current_amount);
  if (prev == null || cur == null || prev === 0 || !item.changed_in_invoice || !sameInvoice(item.changed_in_invoice, item.history?.[0]?.invoice)) return null;
  const diff = cur - prev;
  return `Subiu ${fmtCents(diff, currency)} na fatura de ${monthName(item.changed_in_invoice.month)} (+${fmtPercent1((diff * 100) / prev)}%). Por ano, isso dá ${fmtCents(item.cadence === "annual" ? diff : diff * 12, currency)} a mais.`;
}

const box = { padding: `${SPACE[8]}px ${SPACE[10]}px`, borderRadius: RADIUS.control, background: T.amberLight, color: T.amberInk, ...TYPE.note };
const number = (label, value) => (
  <span style={{ display: "flex", flexDirection: "column", gap: SPACE[2], minWidth: 0 }}>
    <span style={{ ...TYPE.note, color: T.inkLight }}>{label}</span>
    <b style={{ ...MONEY_SIZES.kpi, color: T.ink }}>{value}</b>
  </span>
);

/**
 * CC.36 no computador: o detalhe da assinatura numa gaveta (`SideDrawer` 460). "Uso pouco" grava na hora; "Não é assinatura"
 * grava e fecha, com Desfazer no aviso. "Ver cobranças" leva ao Extrato pela descrição.
 */
export function RecurringChargeSheet({ item, currency, today, pending, onLowUsage, onDismiss, onSeeCharges, onClose, mobile = false, returnFocusTo = null }) {
  const money = (v) => fmtCents(toCents(v), currency);
  const note = increaseNote(item, currency);
  const charges = (item.history ?? []).slice(0, 3);
  const body = (
      <div style={{ display: "flex", flexDirection: "column", gap: mobile ? SPACE[4] : SPACE[12], padding: mobile ? `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` : `0 ${SPACE[24]}px ${SPACE[24]}px` }}>
        {mobile ? null : <span style={{ ...TYPE.note, color: T.inkLight }}>{chargeSubtitle(item, today)}</span>}
        <div style={{ display: "flex", gap: SPACE[16], flexWrap: "wrap", margin: mobile ? `${SPACE[8]}px 0 ${SPACE[4]}px` : undefined }}>
          {item.cadence === "annual" ? null : number("Por mês", money(item.current_amount))}
          {number("Por ano", money(item.yearly_amount))}
          {number("Próxima", item.next_charge ? ddmm(item.next_charge.date) : "—")}
        </div>
        {note ? <div style={box}>{note}</div> : null}
        <b style={{ ...TYPE.kpiLabelMobile, color: T.inkLight }}>Últimas cobranças</b>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {charges.map((c, i) => {
            const rose = item.previous_amount && sameInvoice(item.changed_in_invoice, c.invoice);
            const diff = rose ? toCents(c.amount) - toCents(item.previous_amount) : null;
            return (
              <div key={`${c.invoice.year}-${c.invoice.month}-${i}`} data-testid="charge-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], minHeight: CONTROL_H.md, borderTop: `1px solid ${T.grayLight}` }}>
                <span style={{ ...TYPE.rowText, color: T.ink }}>{`fatura de ${monthName(c.invoice.month)}`}</span>
                <b style={{ ...MONEY_SIZES.row, color: T.ink }}>{money(c.amount)}</b>
                {rose && diff > 0 ? <span style={{ ...TYPE.verdict, background: T.amberLight, color: T.amberInk, padding: BADGE_PAD, borderRadius: RADIUS.pill }}>{`+${fmtCents(diff, currency)}`}</span> : null}
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[12], borderTop: `1px solid ${T.grayLight}`, paddingTop: SPACE[8], minHeight: mobile ? 56 : undefined }}>{/* tokens-ok: "Uso pouco" mín. 56 (CC.36) */}
          <span style={{ display: "flex", flexDirection: "column" }}>
            <b style={{ ...TYPE.rowName, color: T.ink }}>Uso pouco</b>
            <span style={{ ...TYPE.note, color: T.inkLight }}>entra na conta de quanto dá para economizar</span>
          </span>
          <Switch checked={Boolean(item.is_low_usage)} ariaLabel="Uso pouco" disabled={pending} onChange={(v) => onLowUsage(item, v)} />
        </div>
        <Btn variant="secondary" size="xl" full onClick={() => onSeeCharges(item)}>Ver cobranças</Btn>
        <button type="button" disabled={pending} onClick={() => onDismiss(item)} style={{ ...TYPE.buttonMobile, minHeight: mobile ? TOUCH_TARGET : CONTROL_H.lg, border: "none", background: "none", color: T.redDeep, cursor: "pointer" }}>Não é assinatura</button>
        <span style={{ ...TYPE.note, color: T.inkLight, textAlign: "center" }}>{`Não apaga lançamento nem cancela na ${item.name}. Tem Desfazer.`}</span>
      </div>
  );
  if (mobile) return <BottomSheet native writes="change" title={item.name} subtitle={chargeSubtitle(item, today)} sheetHeight="640px" trapFocus returnFocusTo={returnFocusTo} testIdPrefix="charge-sheet" onClose={onClose}>{body}</BottomSheet>;
  return <SideDrawer title={item.name} ariaLabel={item.name} width={SIZE.drawerW} writes="change" onClose={onClose}>{body}</SideDrawer>;
}
