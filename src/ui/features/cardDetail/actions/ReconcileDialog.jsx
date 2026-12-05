import { useRef, useState } from "react";

import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { cardTitle } from "../../cards/model/cardLabels.js";
import { ActionDialogShell } from "./PaidEffectDialog.jsx";

const UPLOAD_LABEL = "Enviar o PDF ou a planilha da fatura do banco";
const GROUPS = ["Só no banco", "Só no Fincla", "Valor diferente"];

/**
 * Janela "Conciliar fatura" (JN.21): o título não leva o mês (a rota só leva o cartão; quem diz a fatura é o PDF), o contexto é o
 * cartão e o envio aceita escolher ou soltar UM arquivo (mais de um de uma vez não entrega nenhum). `onFile(file)` entrega o
 * arquivo ao fluxo de conciliação existente (`CardInvoiceReconciliationPage`), que lê, mostra os 3 grupos e escreve com Desfazer.
 * A janela em si não escreve.
 */
export function ReconcileDialog({ card, isMobile = false, onFile, onClose }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const take = (files) => { if (files?.length === 1) onFile(files[0]); };
  return (
    <ActionDialogShell title="Conciliar fatura" isMobile={isMobile} onClose={onClose}>
      <div style={{ ...TYPE.rowText, color: T.inkMid }}>{cardTitle(card)}</div>
      <div data-testid="reconcile-dropzone" onClick={() => input.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); take(event.dataTransfer?.files); }}
        style={{ minHeight: 96, boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: SPACE[4], background: dragging ? T.blueLight : T.bg, border: `1px dashed ${T.inkFaint}`, borderRadius: RADIUS.control, cursor: "pointer", textAlign: "center" }}>
        <span style={{ ...TYPE.button, color: T.ink }}>{UPLOAD_LABEL}</span>
        <span style={{ ...TYPE.note, color: T.inkLight }}>ou arraste o arquivo para cá</span>
        <input ref={input} type="file" aria-label={UPLOAD_LABEL} accept=".pdf,.csv,.xlsx,.xls,.ofx" onClick={(event) => event.stopPropagation()}
          onChange={(event) => { take(event.target.files); event.target.value = ""; }} style={{ display: "none" }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        <span style={{ ...TYPE.chipLabel, color: T.inkMid }}>Depois de ler, a tela mostra</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE[8] }}>
          {GROUPS.map((name) => <span key={name} data-testid="reconcile-group" style={{ ...TYPE.rowText, color: T.ink, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, padding: `${SPACE[6]}px ${SPACE[12]}px` }}>{name}</span>)}
        </div>
        <span style={{ ...TYPE.note, color: T.inkLight }}>Cada grupo tem a ação ao lado (lançar, excluir, corrigir valor), com Desfazer.</span>
      </div>
      {isMobile ? null : <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn variant="secondary" size="lg" onClick={onClose}>Cancelar</Btn></div>}
    </ActionDialogShell>
  );
}
