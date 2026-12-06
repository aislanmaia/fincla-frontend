import { describe, expect, it } from "vitest";
import {
  PROFILE_SETTINGS_TAB_SLUGS,
  PROFILE_TAB_INTERNAL_TO_SLUG,
  PROFILE_TAB_SLUG_TO_INTERNAL,
  PROFILE_TABS,
  isProfileSettingsTabSlug,
  profileTargetFromSlug,
  profileSettingsTabSlugFromPathname,
} from "../profileSettingsTabs.js";

describe("profileSettingsTabs", () => {
  it("lista slugs em inglês estável", () => {
    expect(PROFILE_SETTINGS_TAB_SLUGS).toContain("account");
    expect(PROFILE_SETTINGS_TAB_SLUGS).toContain("billing");
  });

  it("mapeia slug ↔ id interno", () => {
    expect(PROFILE_TAB_SLUG_TO_INTERNAL.account).toBe("perfil");
    expect(PROFILE_TAB_INTERNAL_TO_SLUG.perfil).toBe("account");
    expect(PROFILE_TAB_SLUG_TO_INTERNAL.billing).toBe("assinatura");
  });

  it("isProfileSettingsTabSlug", () => {
    expect(isProfileSettingsTabSlug("security")).toBe(true);
    expect(isProfileSettingsTabSlug("hack")).toBe(false);
  });

  it("profileSettingsTabSlugFromPathname", () => {
    expect(profileSettingsTabSlugFromPathname("/profile/security")).toBe("security");
    expect(profileSettingsTabSlugFromPathname("/profile/account")).toBe("account");
    expect(profileSettingsTabSlugFromPathname("/dashboard")).toBeNull();
    expect(profileSettingsTabSlugFromPathname("/profile")).toBeNull();
  });

  it("four tabs, each stacking its sections in order", () => {
    expect(PROFILE_TABS.map((t) => [t.id, t.sections])).toEqual([
      ["account", ["perfil", "seguranca"]],
      ["organization", ["organizacao", "membros"]],
      ["integrations", ["whatsapp", "apps-ia"]],
      ["billing", ["assinatura"]],
    ]);
  });

  it.each([
    ["account", "account", null],
    ["organization", "organization", null],
    ["integrations", "integrations", null],
    ["billing", "billing", null],
    ["security", "account", "seguranca"],
    ["members", "organization", "membros"],
    ["whatsapp", "integrations", "whatsapp"],
    ["ai-apps", "integrations", "apps-ia"],
    ["categories", "account", null],
  ])("slug %s opens tab %s and section %s", (slug, tab, section) => {
    expect(isProfileSettingsTabSlug(slug)).toBe(true);
    expect(profileTargetFromSlug(slug)).toEqual({ tab, section });
  });

  it("every legacy slug is still routable", () => {
    for (const slug of ["account", "security", "organization", "members", "categories", "whatsapp", "ai-apps", "billing"]) {
      expect(PROFILE_SETTINGS_TAB_SLUGS).toContain(slug);
    }
  });
});
