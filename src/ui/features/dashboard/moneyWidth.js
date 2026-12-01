/**
 * Largura estimada (em em) de um valor em dinheiro na fonte do app (Geist, algarismos tabulares, peso 600).
 * Medida no navegador: algarismo 0,62; "." e "," 0,23; espaço 0,25; "R$" 1,35. Soma sem medir o DOM, então
 * funciona igual no jsdom e antes da primeira pintura. Folga de 5% para o que a estimativa não vê.
 */
export function moneyWidthEm(text) {
  let em = 0;
  for (const ch of String(text)) {
    if (/\d/.test(ch)) em += 0.62;
    else if (ch === "." || ch === ",") em += 0.23;
    else if (/\s/.test(ch)) em += 0.25;
    else if (ch === "$") em += 0.62;
    else if (/[A-Za-z]/.test(ch)) em += 0.72;
    else em += 0.6;
  }
  return em * 1.05;
}
