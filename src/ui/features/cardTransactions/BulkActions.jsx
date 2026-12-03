import { SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";

const link = { ...TYPE.caption, background: "none", border: "none", padding: 0, color: T.blue, textDecoration: "underline", cursor: "pointer" };

/**
 * EX.28: as ações em lote do computador, só com seleção. As mesmas do celular (T7): "Trocar categoria", "Mover para outra
 * fatura", "Exportar", "Excluir {n}" e "Limpar seleção". Cada ação é de quem chama (`CardActionsHost`, exportação, lixeira).
 * `canMove` = há ao menos uma parcela marcada (só parcela de compra parcelada muda de fatura).
 */
export function BulkActions({ count, canMove = true, busy = false, onCategorize, onMove, onExport, onDelete, onClear }) {
  if (count <= 0) return null;
  return (
    <span role="toolbar" aria-label="Ações em lote" style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", alignItems: "center", gap: SPACE[10], minWidth: 0 }}>
      <button type="button" onClick={onCategorize} disabled={busy} style={link}>Trocar categoria</button>
      <button type="button" onClick={onMove} disabled={busy || !canMove} style={{ ...link, ...(canMove ? null : { color: T.inkGhost, cursor: "default" }) }}>Mover para outra fatura</button>
      <button type="button" onClick={onExport} disabled={busy} style={link}>Exportar</button>
      <button type="button" onClick={onDelete} disabled={busy} style={{ ...link, color: T.redDeep }}>Excluir {count}</button>
      <button type="button" onClick={onClear} style={link}>Limpar seleção</button>
    </span>
  );
}
