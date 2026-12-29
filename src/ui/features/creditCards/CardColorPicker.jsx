import { Check } from "lucide-react";

import { CARD_COLOR_CHOICES } from "../../../api/cardColor.ts";
import { T } from "../../tokens";
import { G } from "../../typography";

const SWATCH = 36; // alvo de toque confortável no celular
const sameColor = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

/**
 * Escolha da cor do cartão: amostras da paleta, uma marcada. `value` é a cor atual (#RRGGBB); `onChange(hex)` recebe a nova.
 * Uma cor que não é da paleta (digitada antes, ou vinda de fora) aparece como amostra extra, marcada, para não sumir.
 */
export function CardColorPicker({ value, onChange, disabled = false }) {
  const extra = value && !CARD_COLOR_CHOICES.some((c) => sameColor(c.hex, value)) ? { hex: value, name: "Personalizada" } : null;
  const choices = extra ? [...CARD_COLOR_CHOICES, extra] : CARD_COLOR_CHOICES;
  return (
    <div role="radiogroup" aria-label="Cor do cartão" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {choices.map((c) => {
        const selected = sameColor(c.hex, value);
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Cor ${c.name}`}
            disabled={disabled}
            onClick={() => onChange(c.hex)}
            style={{
              ...G, width: SWATCH, height: SWATCH, borderRadius: "50%", padding: 0, cursor: disabled ? "default" : "pointer",
              display: "inline-flex", alignItems: "center", justifyContent: "center", background: c.hex,
              border: `2px solid ${T.surface}`, boxShadow: selected ? `0 0 0 2px ${T.ink}` : `0 0 0 1px ${T.border}`,
            }}
          >
            {selected ? <Check size={16} color={T.surface} aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
