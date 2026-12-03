import React from "react";

import { SkelBlock } from "../../components/Skeleton.jsx";
import { RADIUS, WALLET } from "../../tokens";
import { slotOf } from "./WalletStack.jsx";

/**
 * Esqueleto da carteira (§5, situação 1): 1 cartão e 2 faixas, já na altura final da pilha (cartão + 2 faixas) e na posição dos três
 * primeiros lugares, para a carteira entrar no lugar sem pular. Mesma largura e altura de `WalletStack`.
 */
export function WalletSkeleton({ isMobile = false }) {
  const cardH = isMobile ? WALLET.hMobile : WALLET.h;
  const peek = isMobile ? WALLET.peekMobile : WALLET.peek;
  const height = cardH + 2 * peek;
  return (
    <div data-testid="wallet-skeleton" aria-hidden="true" style={{ position: "relative", width: isMobile ? "100%" : WALLET.w, height }}>
      {[2, 1, 0].map((j) => {
        const slot = slotOf(j, { isMobile });
        return (
          <div key={j} style={{ position: "absolute", left: 0, right: 0, top: 0, height: cardH, transform: `translateY(${slot.y}px) scale(${slot.scale})`, transformOrigin: "top center" }}>
            <SkelBlock height={cardH} radius={RADIUS.walletCard} />
          </div>
        );
      })}
    </div>
  );
}
