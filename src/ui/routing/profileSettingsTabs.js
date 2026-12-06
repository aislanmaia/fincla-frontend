/**
 * Separadores de Configurações: slugs em inglês na URL (`/profile/account`, …).
 * IDs internos da página permanecem em PT (estado legado / RENDERERS).
 */

export const PROFILE_SETTINGS_TAB_SLUGS = [
  "account",
  "security",
  "organization",
  "members",
  "categories",
  "whatsapp",
  "ai-apps",
  "integrations",
  "billing",
];

/** @type {Record<string, string>} slug URL → id interno ConfiguracoesPage */
export const PROFILE_TAB_SLUG_TO_INTERNAL = {
  account: "perfil",
  security: "seguranca",
  organization: "organizacao",
  members: "membros",
  categories: "categorias",
  whatsapp: "whatsapp",
  "ai-apps": "apps-ia",
  billing: "assinatura",
};

/** @type {Record<string, string>} id interno → slug URL */
export const PROFILE_TAB_INTERNAL_TO_SLUG = Object.fromEntries(
  Object.entries(PROFILE_TAB_SLUG_TO_INTERNAL).map(([slug, internal]) => [
    internal,
    slug,
  ]),
);

export function isProfileSettingsTabSlug(tab) {
  return typeof tab === "string" && PROFILE_SETTINGS_TAB_SLUGS.includes(tab);
}

/** Primeiro segmento após `/profile/` (sem barra final). Vazio → null. */
export function profileSettingsTabSlugFromPathname(pathname) {
  const raw = String(pathname ?? "").replace(/^\//, "");
  const parts = raw.split("/").filter(Boolean);
  if (parts[0] !== "profile") return null;
  return parts[1] ?? null;
}

/**
 * Perfil em 4 abas. A aba é o primeiro nível da navegação; cada aba empilha suas seções (ids internos acima).
 * O slug da aba é o da URL canônica (`/profile/account`, `/profile/organization`, `/profile/integrations`, `/profile/billing`).
 * Os slugs antigos continuam valendo: abrem a aba que contém a seção e rolam até ela.
 */
export const PROFILE_TABS = [
  { id: "account", label: "Conta", sections: ["perfil", "seguranca"] },
  { id: "organization", label: "Organização", sections: ["organizacao", "membros"] },
  { id: "integrations", label: "Integrações", sections: ["whatsapp", "apps-ia"] },
  { id: "billing", label: "Plano", sections: ["assinatura"] },
];

export const PROFILE_TAB_IDS = PROFILE_TABS.map((t) => t.id);

export const PROFILE_SECTION_LABELS = {
  perfil: "Meu Perfil",
  seguranca: "Segurança",
  organizacao: "Organização",
  membros: "Membros",
  whatsapp: "Assistente WhatsApp",
  "apps-ia": "Apps de IA",
  assinatura: "Assinatura",
};

/** @type {Record<string, { tab: string, section: string | null }>} slug da URL → aba e seção a rolar (null = topo da aba). */
export const PROFILE_SLUG_TO_TARGET = {
  account: { tab: "account", section: null },
  organization: { tab: "organization", section: null },
  integrations: { tab: "integrations", section: null },
  billing: { tab: "billing", section: null },
  security: { tab: "account", section: "seguranca" },
  members: { tab: "organization", section: "membros" },
  whatsapp: { tab: "integrations", section: "whatsapp" },
  "ai-apps": { tab: "integrations", section: "apps-ia" },
  // Sem tela própria hoje (as categorias moraram em Configurações): cai na primeira aba.
  categories: { tab: "account", section: null },
};

/** Slug ausente ou desconhecido → aba Conta. */
export function profileTargetFromSlug(slug) {
  return PROFILE_SLUG_TO_TARGET[slug] ?? PROFILE_SLUG_TO_TARGET.account;
}

export function profileSectionAnchorId(section) {
  return `profile-section-${section}`;
}
