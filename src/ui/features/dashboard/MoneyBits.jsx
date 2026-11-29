import React from "react";
import { T } from "../../tokens";
import { G } from "../../typography";

/**
 * As moedas lado a lado ("R$ 4.800,00 + US$ 800,00"): o que a tela mostra no lugar de um total que a API não
 * conseguiu converter. Cada valor não parte linha; a quebra, se precisar, é no " + ".
 */
export function SideBySide({ items, format }) {
  return items.map((item, i) => (
    <React.Fragment key={item.currency}>
      <span style={{ whiteSpace: "nowrap" }}>{format(item)}</span>
      {i < items.length - 1 ? " + " : null}
    </React.Fragment>
  ));
}

/** O recibo da conversão: a cotação e a data que produziram o total (nunca um total convertido sem ele). */
export function ConversionReceipt({ text, testId = "overview-receipt", style }) {
  if (!text) return null;
  return <div data-testid={testId} style={{ ...G, fontSize: 12, lineHeight: 1.45, color: T.inkGhost, ...style }}>{text}</div>;
}
