import { FC } from "./searchContract.js";

/** O hub de cartões com o cartão selecionado: o destino do "voltar" das telas de dentro de um cartão. */
/** O nome do cartão no centro do topo do celular ("Principal ••4821"). */
export function cardTitleLabel(card) {
  return `${card.description || card.brand || "Cartão"} ••${card.last4 || "••••"}`;
}

export function cardHubTarget(cardId) {
  return { to: "/cards", search: { [FC.VIEW]: "new", [FC.HUB_CARD]: cardId } };
}
