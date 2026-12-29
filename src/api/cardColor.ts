/**
 * Cor do cartão. O servidor guarda `color` opcional (#RRGGBB) e devolve `null` quando a pessoa não escolheu. Nas telas, cartão
 * nunca fica sem cor: o que não tem cor própria recebe uma da paleta, sempre a mesma para o mesmo cartão. É aplicado uma vez só,
 * onde a lista chega (`creditCards.ts`), e as telas leem `card.color` como sempre.
 *
 * A paleta parte dos pares aprovados na prancha (Loja âmbar, Principal roxo, Travel azul); `cardArtGradient` deriva o lado
 * escuro de cada uma.
 */
export const CARD_COLOR_CHOICES = [
  { hex: '#8B5CF6', name: 'Roxo' },
  { hex: '#3B82F6', name: 'Azul' },
  { hex: '#F59E0B', name: 'Âmbar' },
  { hex: '#14B8A6', name: 'Verde-água' },
  { hex: '#EC4899', name: 'Rosa' },
  { hex: '#6366F1', name: 'Índigo' },
  { hex: '#10B981', name: 'Verde' },
  { hex: '#F97316', name: 'Laranja' },
] as const;

const HEX6 = /^#[0-9a-f]{6}$/i;
/** Os cinzas "genéricos" que versões antigas gravavam como se fossem uma escolha: contam como sem cor. */
const GENERIC = /^#(334155|64748b|94a3b8)$/i;

type ColorSubject = { id?: number | string | null; last4?: string | null; color?: string | null };

/** A cor própria do cartão (#RRGGBB válido e não genérico) ou `null`. */
export const ownCardColor = (card: ColorSubject): string | null => {
  const raw = card.color == null ? '' : String(card.color).trim();
  const hex = raw && !raw.startsWith('#') ? `#${raw}` : raw;
  return HEX6.test(hex) && !GENERIC.test(hex) ? hex : null;
};

/** Cor da paleta para um cartão sem cor: fixa por cartão (id + final), não depende dos outros nem da ordem da lista. */
export const autoCardColor = (card: ColorSubject): string => {
  const key = `${card.id ?? ''}:${card.last4 ?? ''}`;
  // FNV-1a seguido de um embaralhamento final: ids e finais parecidos (1:1001, 2:1002…) não podem cair todos na mesma cor.
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return CARD_COLOR_CHOICES[(h >>> 0) % CARD_COLOR_CHOICES.length].hex;
};

/** A cor que a tela mostra: a própria, ou a automática. */
export const resolveCardColor = (card: ColorSubject): string => ownCardColor(card) ?? autoCardColor(card);

export const withCardColor = <T extends ColorSubject>(card: T): T => ({ ...card, color: resolveCardColor(card) });

/** Cor sugerida para um cartão NOVO: a primeira da paleta que nenhum cartão atual usa (se acabarem, recomeça). */
export const suggestCardColor = (cards: ColorSubject[]): string => {
  const used = new Set(cards.map((c) => resolveCardColor(c)));
  return (CARD_COLOR_CHOICES.find((c) => !used.has(c.hex)) ?? CARD_COLOR_CHOICES[cards.length % CARD_COLOR_CHOICES.length]).hex;
};
