import { describe, expect, it } from "vitest";
import { averageFor, averagesFromAlerts, suggestedLimitFromAverage } from "../budgetAverageSuggestion.js";

const m = (amount, currency = "BRL") => ({ amount, currency });
const cat = (id) => ({ tag_id: id, name: id, color: null });

describe("suggestedLimitFromAverage", () => {
  it("rounds UP to the next multiple of 50", () => {
    expect(suggestedLimitFromAverage(m("873.00"), "BRL")).toEqual(m("900.00"));
    expect(suggestedLimitFromAverage(m("900.00"), "BRL")).toEqual(m("900.00"));
    expect(suggestedLimitFromAverage(m("900.01"), "BRL")).toEqual(m("950.00"));
    expect(suggestedLimitFromAverage(m("12.30"), "BRL")).toEqual(m("50.00"));
  });
  it("null / unreadable / non-positive average is absence, never zero", () => {
    expect(suggestedLimitFromAverage(null, "BRL")).toBeNull();
    expect(suggestedLimitFromAverage(undefined, "BRL")).toBeNull();
    expect(suggestedLimitFromAverage(m("abc"), "BRL")).toBeNull();
    expect(suggestedLimitFromAverage(m("0.00"), "BRL")).toBeNull();
  });
  it("keeps the currency and refuses an average in another currency than the budget's", () => {
    expect(suggestedLimitFromAverage(m("120.00", "USD"), "USD")).toEqual(m("150.00", "USD"));
    expect(suggestedLimitFromAverage(m("120.00", "USD"), "BRL")).toBeNull();
  });
});

describe("averagesFromAlerts", () => {
  it("collects the 3-month average per category from trend and on-track alerts", () => {
    const map = averagesFromAlerts({
      alerts: [
        { type: "category_above_average", category: cat("t-food"), budget: null, trend: { average: m("873.00") } },
        { type: "budget_near_limit", category: cat("t-fun"), budget: { average: m("400.00") }, trend: { average: m("410.00") } },
        { type: "budget_exceeded", category: cat("t-x"), budget: { average: null }, trend: null },
        { type: "categories_on_track", category: null, budget: null, on_track_categories: [{ category: cat("t-health"), spent: m("10.00"), average: m("120.00") }] },
        { type: "no_income", category: null, budget: null },
      ],
    });
    expect(averageFor(map, "t-food", "BRL")).toEqual(m("873.00"));
    expect(averageFor(map, "t-fun", "BRL")).toEqual(m("410.00"));
    expect(averageFor(map, "t-health", "BRL")).toEqual(m("120.00"));
    expect(averageFor(map, "t-x", "BRL")).toBeNull();
  });
  it("keeps one average per category AND currency: a USD entry never overwrites the BRL one", () => {
    const map = averagesFromAlerts({
      alerts: [
        { type: "category_above_average", category: cat("t-food"), budget: null, trend: { average: m("873.00", "BRL") } },
        { type: "categories_on_track", category: null, budget: null, on_track_categories: [{ category: cat("t-food"), spent: m("1.00", "USD"), average: m("80.00", "USD") }] },
      ],
    });
    expect(averageFor(map, "t-food", "BRL")).toEqual(m("873.00", "BRL"));
    expect(averageFor(map, "t-food", "USD")).toEqual(m("80.00", "USD"));
    expect(averageFor(map, "t-food", "EUR")).toBeNull();
  });
  it("empty on a missing response", () => {
    expect(averagesFromAlerts(null).size).toBe(0);
  });
});
