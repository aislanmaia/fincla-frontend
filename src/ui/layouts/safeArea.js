// Áreas seguras do aparelho: só o que o próprio aparelho informa (entalhe, barra de início).
// No navegador o Chrome/Safari já ocupam o topo, então vale 0; no app instalado (PWA) com entalhe,
// vale a altura dele. Exige `viewport-fit=cover` no `index.html`. Nunca some um piso fixo aqui:
// os 47 px do mockup do iPhone eram faixa vazia no navegador.

export const SAFE_TOP = "env(safe-area-inset-top, 0px)";
export const SAFE_BOTTOM = "env(safe-area-inset-bottom, 0px)";
// Laterais: só valem com o aparelho deitado (o entalhe vai para um lado). Em pé são 0, então o retrato não muda.
// Regra: o FUNDO sangra até a borda; o CONTEÚDO e as barras fixas (menu, topo, abas) recuam por estas medidas.
export const SAFE_LEFT = "env(safe-area-inset-left, 0px)";
export const SAFE_RIGHT = "env(safe-area-inset-right, 0px)";
