import React, { useRef, useState } from "react";

import { AnchoredMenu } from "../../../components/AnchoredMenu.jsx";
import { BottomSheet } from "../../../components/BottomSheet.jsx";
import { MenuItem, MenuSection } from "../../../components/MenuSection.jsx";
import { Btn } from "../../../components/primitives.jsx";
import { RADIUS, SPACE, T } from "../../../tokens.js";
import { TYPE } from "../../../typography.js";
import { SORT_FAMILY, SORT_RATE } from "./listModel.js";

const MENU_W = 300;

/** “+ Cadastrar dívida” (L2): menu com os dois cadastros (computador). */
export function CreateMenuButton({ onQuick, onComplete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <span ref={ref} data-spec="L2" style={{ display: "inline-flex" }}>
        <Btn variant="dark" size="lg" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>+ Cadastrar dívida</Btn>
      </span>
      {open ? (
        <AnchoredMenu anchorRef={ref} width={MENU_W} onClose={() => setOpen(false)} style={{ borderRadius: RADIUS.panel, boxShadow: T.panel, padding: SPACE[4] }}>
          <MenuItem label="Cadastro rápido" onSelect={() => { setOpen(false); onQuick(); }} />
          <MenuItem label="Cadastro completo" onSelect={() => { setOpen(false); onComplete(); }} />
        </AnchoredMenu>
      ) : null}
    </>
  );
}

const two = (title, hint) => (
  <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
    <span>{title}</span>
    <span style={{ ...TYPE.rowMeta, color: T.inkGhost }}>{hint}</span>
  </span>
);

/** Folha do ⋯ do celular (L-M12): Cadastrar dívida, Ordenar por (✓ na escolhida) e Cancelar. Sem “Simular empréstimo novo”. */
export function MobileMenuSheet({ sort, onSort, onQuick, onComplete, onClose }) {
  return (
    <BottomSheet native trapFocus writes={null} title="" ariaLabel="Mais ações de dívidas" onClose={onClose}>
      <div data-spec="L-M12" style={{ paddingBottom: SPACE[16] }}>
        <MenuSection title="Cadastrar dívida" mobile>
          <MenuItem mobile label={two("Cadastro rápido", "parcela, quantas faltam e o vencimento")} badge="›" onSelect={onQuick} />
          <MenuItem mobile label={two("Cadastro completo", "valor, taxa e sistema: o Fincla calcula os juros")} badge="›" onSelect={onComplete} />
        </MenuSection>
        <MenuSection title="Ordenar por" mobile>
          <MenuItem mobile label="Tipo" badge={sort === SORT_FAMILY ? "✓" : null} onSelect={() => onSort(SORT_FAMILY)} />
          <MenuItem mobile label="Mais cara primeiro" badge={sort === SORT_RATE ? "✓" : null} onSelect={() => onSort(SORT_RATE)} />
        </MenuSection>
        <MenuItem mobile label="Cancelar" onSelect={onClose} />
      </div>
    </BottomSheet>
  );
}
