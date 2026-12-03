import { Btn } from "../../../components/primitives.jsx";
import { SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { cardTitle } from "../../cards/model/cardLabels.js";
import { plural } from "../../cards/model/format.js";
import { ConfirmShell, useConfirm, useCounts } from "./ArchiveCardDialog.jsx";

const bold = (text) => <b style={{ ...TYPE.rowName, color: T.ink }}>{text}</b>;

/**
 * "Excluir {cartão}?" (TI.106, D95), aberto pelo botão "Excluir cartão" do `EditCardDialog`. Diz o que se perde com as contagens reais
 * (`loadCounts`): as faturas são apagadas e as compras ficam em Transações sem cartão e sem fatura. Sem Desfazer: por isso "arquivar"
 * é oferecido na própria janela (`onArchiveInstead`). `onConfirm()` faz o DELETE e devolve `{ ok }` (quem chama; ver `useCardArchive`).
 */
export function DeleteCardDialog({ card, loadCounts, isMobile = false, onConfirm, onArchiveInstead, onClose }) {
  const counts = useCounts(loadCounts);
  const { busy, error, run } = useConfirm(onConfirm, onClose, "Não foi possível excluir o cartão.");
  return (
    <ConfirmShell title={`Excluir ${cardTitle(card)}?`} role="alertdialog" isMobile={isMobile} busy={busy} onClose={onClose}>
      <p data-testid="delete-counts" aria-busy={counts === null ? "true" : undefined} style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>
        {counts ? <>Isto {bold(counts.invoices === 1 ? "apaga a fatura" : `apaga as ${plural(counts.invoices, "fatura", "faturas")}`)}, com as datas de pagamento. {counts.purchases === 1 ? <>A {bold("compra")} continua</> : <>As {bold(plural(counts.purchases, "compra", "compras"))} continuam</>} em Transações, mas {bold("sem cartão e sem fatura")}.</>
          : <>Isto {bold("apaga as faturas do cartão")}, com as datas de pagamento. As {bold("compras")} continuam em Transações, mas {bold("sem cartão e sem fatura")}.</>}
      </p>
      <p data-testid="delete-archive-hint" style={{ ...TYPE.rowText, margin: 0, color: T.inkMid }}>
        Se você cancelou o cartão, prefira{" "}
        <button type="button" onClick={onArchiveInstead} disabled={busy} style={{ ...TYPE.rowText, border: 0, background: "none", padding: 0, cursor: "pointer", color: T.blue, textDecoration: "underline" }}>arquivar</button>
        : guarda tudo e tira da carteira.
      </p>
      {error ? <div role="alert" style={{ ...TYPE.note, color: T.redDeep }}>{error}</div> : null}
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: SPACE[8] }}>
        {isMobile ? null : <Btn variant="secondary" size="lg" disabled={busy} onClick={onClose}>Cancelar</Btn>}
        <Btn variant="red" size={isMobile ? "xl" : "lg"} full={isMobile} disabled={busy} onClick={run} style={{ background: T.redDeep, borderColor: T.redDeep }}>{busy ? "Excluindo…" : "Excluir cartão"}</Btn>
      </div>
    </ConfirmShell>
  );
}
