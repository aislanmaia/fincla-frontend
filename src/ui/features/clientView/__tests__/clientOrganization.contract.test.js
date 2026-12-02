// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import apiClient from "../../../../api/client";
import { getMyOrganizations, getOrganization } from "../../../../api/organizations";

/**
 * Spec section 4: the client's organization (`GET /v1/organizations/{id}`) reaches the screens in the same
 * shape as the personal one (`/memberships/my-organizations`), which is what the overview already receives.
 * The wire object is `OrganizationResponse` of the API: one mapper serves both routes.
 */
const wire = (monthlyIncome) => ({
  id: "22222222-2222-4222-8222-222222222222",
  name: "Família Camila",
  description: null,
  base_currency: "EUR",
  org_type: "personal",
  monthly_income: monthlyIncome,
  avatar_url: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: null,
});
const original = apiClient.defaults.adapter;
const serve = (organization) => {
  apiClient.defaults.adapter = async (config) => ({
    status: 200, statusText: "OK", headers: {}, config,
    data: structuredClone(config.url === "/memberships/my-organizations"
      ? { total: 1, organizations: [{ organization, membership: { id: "m", role: "consultant", created_at: "2026-01-01T00:00:00Z" } }] }
      : organization),
  });
};
afterEach(() => { apiClient.defaults.adapter = original; });

describe("client organization contract", () => {
  it.each([
    ["declared income", { amount: "9200.00", currency: "EUR" }, 9200],
    ["no declared income (never zero)", null, null],
  ])("%s", async (_label, income, expected) => {
    serve(wire(income));
    const single = await getOrganization(wire(income).id);
    const listed = (await getMyOrganizations()).organizations[0].organization;
    expect(single).toEqual(listed);
    expect(single.monthly_income).toBe(expected);
    expect(single.base_currency).toBe("EUR");
  });
});
