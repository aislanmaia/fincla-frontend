import { BottomSheet } from "../../components/BottomSheet.jsx";
import { Btn } from "../../components/primitives.jsx";
import { SPACE, T } from "../../tokens.js";
import { MONEY_SIZES, TYPE } from "../../typography.js";
import { ddmm, fmtCents, monthName, toCents } from "../cards/model/format.js";

/**
 * CC.37: "{name} entrou nas assinaturas" (celular). Abre ao tocar num aviso `new`: as 3 cobranças em ordem cronológica, a nota "Já conta
 * nos totais…", "Entendi" (primário) e "Não é assinatura". As ações chegam por prop e são as mesmas da assinatura (Desfazer no aviso).
 */
export function RecurringFoundSheet({ alert, currency, pending, onAck, onDismiss, onClose, returnFocusTo = null }) {
  const item = alert.item;
  const charges = [...(item?.history ?? [])].slice(0, 3).reverse();
  const day = item?.history?.[0]?.date ? Number(item.history[0].date.slice(8, 10)) : null;
  return (
    <BottomSheet native writes="change" title={`${alert.name} entrou nas assinaturas`} sheetHeight="470px" trapFocus returnFocusTo={returnFocusTo} testIdPrefix="found-sheet" onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6], padding: `${SPACE[8]}px ${SPACE[16]}px ${SPACE[24]}px` }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {charges.map((c, i) => (
            <div key={`${c.invoice.year}-${c.invoice.month}-${i}`} data-testid="found-charge" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[8], minHeight: 52, padding: `0 ${SPACE[4]}px`, borderTop: i === 0 ? "none" : `1px solid ${T.grayLight}` }}>{/* tokens-ok: linha mín. 52 (CC.37) */}
              <span style={{ ...TYPE.rowText, color: T.ink }}>{`${ddmm(c.date)} · fatura de ${monthName(c.invoice.month)}`}</span>
              <b style={{ ...MONEY_SIZES.row, color: T.ink }}>{fmtCents(toCents(c.amount), currency)}</b>
            </div>
          ))}
        </div>
        <span style={{ ...TYPE.note, color: T.inkLight, marginTop: SPACE[6] }}>{`Já conta nos totais (${fmtCents(toCents(alert.amount), currency)} por mês, perto do dia ${day ?? "—"}) e você recebe aviso se o preço mudar.`}</span>
        <Btn variant="dark" size="xl" full disabled={pending} style={{ marginTop: SPACE[8] }} onClick={onAck}>Entendi</Btn>
        <Btn variant="secondary" size="xl" full disabled={pending} onClick={onDismiss}>Não é assinatura</Btn>
      </div>
    </BottomSheet>
  );
}
