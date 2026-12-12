import { describe, expect, it } from "vitest";
import { clientReportTabFor, isClientReportTab } from "../consultantReportTabs";

describe("isClientReportTab", () => {
  it("accepts only active tab ids", () => {
    expect(isClientReportTab("debts")).toBe(true);
    expect(isClientReportTab("overview")).toBe(true);
    expect(isClientReportTab("nope")).toBe(false);
    expect(isClientReportTab(undefined)).toBe(false);
  });
});

describe("clientReportTabFor", () => {
  it("opens Dívidas for a client with a late installment, the default otherwise", () => {
    expect(clientReportTabFor({ late_debt_installments: 2 })).toBe("debts");
    expect(clientReportTabFor({ late_debt_installments: 0 })).toBeUndefined();
    expect(clientReportTabFor({})).toBeUndefined();
  });
});
