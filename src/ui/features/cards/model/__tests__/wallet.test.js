import { describe, it, expect } from "vitest";
import { isActiveCard, walletSummary, walletOrder, showcasePageSize, showcasePage, layoutBand } from "../wallet.js";
import { toInvoice as realToInvoice } from "../invoiceStatus.js";
const toInvoice = (raw, currency) => realToInvoice(raw, currency, { today: "2026-11-27" });

const mk = (n, archived = false) => Array.from({ length: n }, (_, i) => ({ id: i + 1, public_id: `p${i + 1}`, description: `C${i + 1}`, archived_at: archived ? "2026-10-01" : null }));

describe("N39 carteira e arquivados", () => {
  it("20 cards, 2 archived", () => {
    const s = walletSummary([...mk(18), ...mk(2, true).map((c, i) => ({ ...c, id: 100 + i }))]);
    expect(s.active).toHaveLength(18);
    expect(s.archived).toHaveLength(2);
    expect(s).toMatchObject({ state: "many", seeAllLabel: "Ver todos os cartões (18)", archivedLabel: "Cartões arquivados (2) ›", addAnother: false, lastPurchases: 4 });
  });
  it("one active: no 'Ver todos', 'Adicionar outro cartão', 6 purchases", () => {
    expect(walletSummary(mk(1))).toMatchObject({ state: "single", seeAllLabel: null, archivedLabel: null, addAnother: true, addAnotherLabel: "+ Adicionar outro cartão", lastPurchases: 6 });
  });
  it("only archived: empty with the link (T118)", () => {
    expect(walletSummary(mk(3, true))).toMatchObject({ state: "only-archived", seeAllLabel: null, archivedLabel: "Cartões arquivados (3) ›" });
  });
  it("no cards: empty", () => {
    expect(walletSummary([])).toMatchObject({ state: "empty", archivedLabel: null });
    expect(walletSummary(null).state).toBe("empty");
  });
  it("2 active: 'Ver todos (2)' and no 'adicionar outro'", () => {
    expect(walletSummary(mk(2))).toMatchObject({ state: "many", seeAllLabel: "Ver todos os cartões (2)", addAnother: false });
  });
  it("an archived card is not active", () => {
    expect(isActiveCard({ archived_at: "2026-01-01" })).toBe(false);
    expect(isActiveCard({ archived_at: null })).toBe(true);
    expect(isActiveCard({})).toBe(true);
  });
});

describe("N40 ordem da carteira", () => {
  const inv = (o) => toInvoice({ year: 2026, month: 11, status: "open", due_date: "2026-12-07", total_amount: "10.00", items_count: 1, ...o }, "BRL");
  const principal = { card: { id: 1, public_id: "pub-1", description: "Principal" }, focus: inv({}) };
  const loja = { card: { id: 2, public_id: "pub-2", description: "Loja" }, focus: inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-11-17" }) };
  const travel = { card: { id: 3, public_id: "pub-3", description: "Travel" }, focus: inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-02" }) };
  const names = (l) => l.map((e) => e.card.description);
  it("the card of the URL goes first (by id or public id)", () => {
    expect(names(walletOrder([principal, loja, travel], { urlCard: "pub-3" }))[0]).toBe("Travel");
    expect(names(walletOrder([principal, loja, travel], { urlCard: "1" }))[0]).toBe("Principal");
  });
  it("otherwise the oldest overdue, then the closed with the nearest due date, then the first", () => {
    expect(names(walletOrder([principal, travel, loja], {}))).toEqual(["Loja", "Principal", "Travel"]);
    expect(names(walletOrder([principal, travel], {}))).toEqual(["Travel", "Principal"]);
    expect(names(walletOrder([principal, { ...loja, focus: inv({}) }], {}))).toEqual(["Principal", "Loja"]);
  });
  it("the oldest overdue wins between two", () => {
    const older = { card: { id: 4, description: "Velha" }, focus: inv({ status: "open", closing_date: "2026-11-10", is_overdue: true, due_date: "2026-10-01" }) };
    expect(names(walletOrder([loja, older], {}))[0]).toBe("Velha");
  });
  it("closed with the nearest due date wins between two closed", () => {
    const later = { card: { id: 5, description: "Tarde" }, focus: inv({ status: "open", closing_date: "2026-11-10", due_date: "2026-12-20" }) };
    expect(names(walletOrder([later, travel], {}))[0]).toBe("Travel");
  });
  it("an unknown URL card falls back to the rules; archived is never in front", () => {
    expect(names(walletOrder([principal, loja], { urlCard: "zzz" }))[0]).toBe("Loja");
    const arch = { card: { id: 9, public_id: "pub-9", description: "Velho", archived_at: "2026-01-01" }, focus: null };
    expect(names(walletOrder([principal, arch], { urlCard: "pub-9" }))).toEqual(["Principal"]);
  });
  it("the rest keeps its order", () => {
    expect(names(walletOrder([principal, loja, travel], { urlCard: "pub-3" }))).toEqual(["Travel", "Principal", "Loja"]);
  });
});

describe("N41 vitrine paginada", () => {
  // Áreas medidas da grade (viewport menos insets/pad da SPEC): 1440x900, 1920x1080, 2560x1080.
  it("1440 → 12, 1920 → 15, 2560 → 18", () => {
    expect(showcasePageSize({ areaWidth: 1244, areaHeight: 732 })).toBe(12);
    expect(showcasePageSize({ areaWidth: 1724, areaHeight: 912 })).toBe(15);
    expect(showcasePageSize({ areaWidth: 2364, areaHeight: 912 })).toBe(18);
  });
  it("gaps of the board: 24 across, 20 down", () => {
    // 3 rows of 213.6 + 2 gaps of 20 = 680.8: 681 fits, 680 does not
    expect(showcasePageSize({ areaWidth: 1244, areaHeight: 681 })).toBe(12);
    expect(showcasePageSize({ areaWidth: 1244, areaHeight: 680 })).toBe(8);
    // 3 columns of 378.7 + 2 gaps of 24 fit in 1184 (with a 20 gap it would take 4 columns)
    expect(showcasePageSize({ areaWidth: 1184, areaHeight: 900 })).toBe(9);
  });
  it("never fewer than 8 per page", () => {
    expect(showcasePageSize({ areaWidth: 300, areaHeight: 200 })).toBe(8);
    expect(showcasePageSize({ areaWidth: 0, areaHeight: 0 })).toBe(8);
  });
  it("a taller area fits more rows", () => {
    expect(showcasePageSize({ areaWidth: 1244, areaHeight: 1000 })).toBe(16);
  });
  it("20 cards at 1440: page 1 = 12, 'Próximos 8', '1 / 2'", () => {
    expect(showcasePage({ total: 20, perPage: 12, page: 1 })).toEqual({ start: 0, end: 12, pages: 2, page: 1, nextLabel: "Próximos 8", indicator: "1 / 2" });
    expect(showcasePage({ total: 20, perPage: 12, page: 2 })).toEqual({ start: 12, end: 20, pages: 2, page: 2, nextLabel: null, indicator: "2 / 2" });
  });
  it("page is clamped; next label never exceeds a page", () => {
    expect(showcasePage({ total: 20, perPage: 12, page: 9 }).page).toBe(2);
    expect(showcasePage({ total: 20, perPage: 12, page: 0 }).page).toBe(1);
    expect(showcasePage({ total: 40, perPage: 12, page: 1 }).nextLabel).toBe("Próximos 12");
    expect(showcasePage({ total: 5, perPage: 12, page: 1 })).toMatchObject({ pages: 1, nextLabel: null, indicator: "1 / 1" });
  });
});

describe("N42 faixas de layout", () => {
  it("boundaries", () => {
    const b = layoutBand;
    expect([b(767), b(768), b(959), b(960), b(1535), b(1536), b(2239), b(2240)]).toEqual(["mobile", "tablet", "tablet", "desktop", "desktop", "three-columns", "three-columns", "two-bands"]);
    expect(b(390)).toBe("mobile");
    expect(b(3000)).toBe("two-bands");
  });
});
