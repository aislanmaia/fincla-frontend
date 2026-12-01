import { describe, expect, it } from "vitest";

import { personalAreaDecision } from "../../consultant/consultantAccess.js";
import {
  canReconcile, firstNameOf, hasConsultantLink, isConsultantPath, personalAccount, resolveAccountInView, returnPathFor,
} from "../viewedAccount.js";

const own = { organization: { id: "own", name: "Minha casa", monthly_income: 5000 }, membership: { role: "owner" } };
const personal = personalAccount({ activeOrgId: "own", organizations: [own] });
const choice = { organizationId: "cli", clientName: "Camila Duarte", origin: "portfolio" };
const client = { id: "cli", name: "Família Duarte", monthly_income: null };
const resolve = (over = {}) => resolveAccountInView({ choice, sessionReady: true, load: { organizationId: "cli", status: "ready", organization: client }, personal, ...over });

describe("personal account", () => {
  it("is derived from the session as before", () => {
    expect(personal).toEqual({ organizationId: "own", organization: own.organization, role: "owner" });
    expect(personalAccount({ activeOrgId: null, organizations: [] })).toEqual({ organizationId: null, organization: null, role: null });
  });

  it("without a choice it is the account on screen, ready", () => {
    expect(resolve({ choice: null })).toMatchObject({ isClientView: false, status: "ready", scopeKey: "personal", organizationId: "own", role: "owner", clientName: "" });
  });
});

describe("client view", () => {
  it("R1/R5/R10: the client's organization, role consultant", () => {
    expect(resolve()).toMatchObject({ isClientView: true, status: "ready", organizationId: "cli", organization: client, role: "consultant", clientName: "Camila Duarte", clientFirstName: "Camila", scopeKey: "client:cli" });
  });

  it.each([
    ["nothing known yet", { load: { organizationId: null, status: "idle", organization: null } }, "loading"],
    ["the session still loading", { sessionReady: false }, "loading"],
    ["what is known is of another client", { load: { organizationId: "other", status: "ready", organization: { id: "other" } } }, "loading"],
    ["loading", { load: { organizationId: "cli", status: "loading", organization: null } }, "loading"],
    ["error", { load: { organizationId: "cli", status: "error", organization: null } }, "error"],
    ["lost", { load: { organizationId: "cli", status: "lost", organization: null } }, "lost"],
  ])("R1/R9: %s — no organization at all, never the personal one", (_label, over, status) => {
    expect(resolve(over)).toMatchObject({ isClientView: true, status, organizationId: null, organization: null, clientOrganizationId: "cli", clientName: "Camila Duarte" });
  });

  it("without a person's name, the organization's", () => {
    expect(resolve({ choice: { ...choice, clientName: "" } })).toMatchObject({ clientName: "Família Duarte", clientFirstName: "Família" });
  });
});

describe("rules", () => {
  it("R4: only a consultant membership of that organization", () => {
    const list = [{ organization: { id: "cli" }, membership: { role: "consultant" } }, { organization: { id: "m" }, membership: { role: "member" } }];
    expect(hasConsultantLink(list, "cli")).toBe(true);
    expect(hasConsultantLink(list, "m")).toBe(false);
    expect(hasConsultantLink(list, "other")).toBe(false);
    expect(hasConsultantLink(undefined, "cli")).toBe(false);
  });

  it("R5: owner and consultant reconcile; member and no role do not", () => {
    expect(["owner", "consultant", "member", null, undefined].map(canReconcile)).toEqual([true, true, false, false, false]);
  });

  it("R6: a consultant without a personal account stays on a personal screen only with a client", () => {
    const user = { is_consultant: true, subscription: { is_entitled: true, status: "active", features: ["multi_org_dashboard"] } };
    expect(personalAreaDecision("/transactions", user, false)).toBe("leave");
    expect(personalAreaDecision("/transactions", user, false, false)).toBe("leave");
    expect(personalAreaDecision("/transactions", user, false, true)).toBe("stay");
  });

  it("R7: consultant routes", () => {
    expect(["/consultant", "/consultant/clients/1", "/dashboard", "/transactions", "/"].map(isConsultantPath)).toEqual([true, true, false, false, false]);
  });

  it("leaving goes back to where the consultant came from", () => {
    expect(returnPathFor(choice)).toBe("/consultant/clients");
    expect(returnPathFor({ ...choice, origin: "report" })).toBe("/consultant/clients/cli");
  });

  it("first name", () => {
    expect(["Camila Duarte", "  Ana  Paula ", "Bruno", "", null].map(firstNameOf)).toEqual(["Camila", "Ana", "Bruno", "", ""]);
  });
});
