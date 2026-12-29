import { describe, expect, it } from 'vitest';
import { CARD_COLOR_CHOICES, autoCardColor, ownCardColor, resolveCardColor, suggestCardColor, withCardColor } from '../cardColor';

const palette = CARD_COLOR_CHOICES.map((c) => c.hex as string);

describe('cardColor', () => {
  it('keeps the color the person chose', () => {
    expect(resolveCardColor({ id: 1, last4: '4821', color: '#123ABC' })).toBe('#123ABC');
    expect(resolveCardColor({ id: 1, last4: '4821', color: '123abc' })).toBe('#123abc');
  });
  it('a card without color gets a palette color, always the same one', () => {
    const card = { id: 7, last4: '1111', color: null };
    expect(palette).toContain(resolveCardColor(card));
    expect(resolveCardColor(card)).toBe(resolveCardColor({ ...card }));
    expect(withCardColor(card).color).toBe(autoCardColor(card));
  });
  it('treats empty, invalid and the old generic grays as no color', () => {
    for (const color of [null, undefined, '', 'azul', '#12', '#334155', '#64748B', '94a3b8']) {
      expect(ownCardColor({ id: 1, last4: '1', color })).toBeNull();
      expect(palette).toContain(resolveCardColor({ id: 1, last4: '1', color }));
    }
  });
  it('different cards do not all land on one color', () => {
    const colors = new Set([1, 2, 3, 4, 5, 6].map((id) => resolveCardColor({ id, last4: String(1000 + id), color: null })));
    expect(colors.size).toBeGreaterThan(2);
  });
  it('suggests the first palette color no current card uses', () => {
    expect(suggestCardColor([])).toBe(palette[0]);
    expect(suggestCardColor([{ id: 1, last4: '1', color: palette[0] }])).toBe(palette[1]);
    expect(suggestCardColor([{ id: 1, last4: '1', color: palette[0] }, { id: 2, last4: '2', color: palette[1] }])).toBe(palette[2]);
  });
  it('starts over when every color is taken', () => {
    const all = palette.map((color, i) => ({ id: i, last4: String(i), color }));
    expect(palette).toContain(suggestCardColor(all));
  });
});
