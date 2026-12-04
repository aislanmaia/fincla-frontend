import { describe, expect, it } from "vitest";

import { WALLET } from "../../../tokens";
import { keepMoneyTogether } from "../FocusedInvoiceCard.jsx";
import { slotOf } from "../WalletStack.jsx";

describe("slotOf with fewer cards than the full stack", () => {
  it("puts a single card at the top, with no empty band above it", () => {
    expect(slotOf(0, { isMobile: true, count: 1 }).y).toBe(0);
  });
  it("with two cards, the back card is at the top and the front one peek below", () => {
    expect(slotOf(1, { isMobile: true, count: 2 }).y).toBe(0);
    expect(slotOf(0, { isMobile: true, count: 2 }).y).toBe(WALLET.peekMobile);
  });
  it("with three or more cards, keeps the full stack", () => {
    expect(slotOf(0, { isMobile: true, count: 5 }).y).toBe(2 * WALLET.peekMobile);
    expect(slotOf(2, { isMobile: true, count: 5 }).y).toBe(0);
  });
});

describe("keepMoneyTogether", () => {
  it("binds the currency symbol to the number", () => {
    expect(keepMoneyTogether("↑ R$ 473,95 (+35,2%) vs novembro · R$ 1.347,53")).toBe("↑ R$\u00a0473,95 (+35,2%) vs novembro · R$\u00a01.347,53");
  });
});
