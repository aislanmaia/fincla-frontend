import { describe, expect, it } from "vitest";
import { personalOrganizations } from "../personalOrganizations.js";

const entry = (id, role) => ({ organization: { id, name: id }, membership: { id: `m-${id}`, role } });

describe("personalOrganizations — o que conta como 'Minha conta'", () => {
  it("descarta os vínculos de consultor (orgs de cliente)", () => {
    expect(personalOrganizations([entry("cliente", "consultant")])).toEqual([]);
  });

  it("mantém owner e member, na ordem em que vieram", () => {
    const own = entry("minha", "owner");
    const shared = entry("familia", "member");
    expect(personalOrganizations([entry("cliente", "consultant"), own, shared])).toEqual([own, shared]);
  });

  it("lista ausente vira lista vazia", () => {
    expect(personalOrganizations(undefined)).toEqual([]);
  });
});
