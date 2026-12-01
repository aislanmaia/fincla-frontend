import React from "react";

// "R$ 950.000", "+R$ 1.060.000,00", "−US$ 12,50", "€ 5": símbolo (com sinal opcional) + espaço opcional + número.
const MONEY_TOKEN = /([+−\-–]?(?:[A-Z]{1,3}\$|€|£)[  ]?\d[\d.,]*\d|[+−\-–]?(?:[A-Z]{1,3}\$|€|£)[  ]?\d)/g;

/**
 * Um texto montado com dinheiro no meio ("média de R$ 2.200.000 por lançamento") com cada valor num bloco que não
 * parte linha: a quebra pode cair entre as palavras, nunca entre o "R$" e o número. O texto em si não muda.
 */
export function atomicMoney(text) {
  if (typeof text !== "string" || !text) return text;
  const parts = text.split(MONEY_TOKEN);
  if (parts.length === 1) return text;
  return parts.map((part, i) => (i % 2 === 1 ? <span key={i} style={{ whiteSpace: "nowrap" }}>{part}</span> : <React.Fragment key={i}>{part}</React.Fragment>));
}
