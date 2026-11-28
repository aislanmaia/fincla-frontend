# DESIGN.md — Fincla Frontend (guia prático)

> Porta de entrada concisa do design. A **fonte da verdade é o código**:
> `src/ui/tokens.js`, `src/ui/typography.js`, `src/ui/components/primitives.jsx` e
> `src/ui/features/moodV4.jsx`. [`docs/finly-design-system.md`](docs/finly-design-system.md)
> traz o detalhamento longo. **Este arquivo distila o essencial e define como construir telas
> novas.** Em conflito, vencem tokens.js/primitives.jsx.
>
> O design da Fincla tem vida própria: os antigos `finly-v4-full (13|14).jsx` eram só o
> transporte do protótipo feito no chat e foram removidos.

## Princípios
- **Inline styles + objeto `T`** (de `tokens.js`). **Sem Tailwind** por enquanto.
- **Mobile-first.** Layout de coluna única no mobile; o desktop expande para multi-coluna.
- **Lógica financeira mora no backend.** A UI só apresenta (nunca recalcula saldo/capacidade).
- Números sempre com `...NUM` (`tabular-nums`). **Valores em dinheiro: `...MONEY`** (ver Tipografia).

## Paleta (de `tokens.js`, objeto `T`)
- Fundo app `bg #F8F7F5` · superfície `surface #FFFFFF` · borda `border #E2E5EA`.
- Tinta: `ink #0F0F0D` · `inkMid #374151` · `inkLight #4B5563` · `inkGhost #9CA3AF`.
- Semânticas: `blue #2563EB`, `red #DC2626`, `green #059669`, `amber #D97706`, `purple #7C3AED`
  (cada uma com `*Light` para fundos e `*Bar` para barras).
- Sombras: `sm` (cards), `md` (hover/elevado), `lg` (modais), `dark` (painel dark do login).

## Tipografia
- **Sans** `G` = Geist (`'Geist','DM Sans',system-ui`). Corpo/labels/números.
- **Serif itálica** `S` = Instrument Serif itálico — **acento** em títulos (a "assinatura" Fincla).
- **Mono** `M_MONO` = Geist Mono (rótulos técnicos/mood). **Não usar em valores em dinheiro.**
- **Dinheiro** `MONEY` (`typography.js`) = Geist + `tabular-nums`, um estilo só para todo valor em
  moeda (saldo, KPI, linha de lista, total). Use `{ ...MONEY, fontSize, fontWeight }`; peso e tamanho
  são de quem usa, a família não. **A serifa fica só no título** — nunca em valor. A Visão Geral
  (`features/dashboard/*`) já segue isto; telas antigas migram aos poucos.
- **Título de página = dual-font** via `<PageTitle sans="..." serif="..." />`: Geist 30/800 +
  Instrument Serif itálico 32. Ex.: "Minhas **Contas**" (a 2ª palavra em serif itálico).

## Componentes base (de `primitives.jsx`) — use sempre estes
- `Card` — `borderRadius 14`, `border 1px T.border`, `boxShadow T.sm`; hover (se clicável) → `md` + `translateY(-1px)`.
- `Btn` — `borderRadius 9`, `border 1.5px`; variantes: `dark` (CTA primário), `blue` (seleção/ação contextual), `outGray` (default),
  `outPurp`/`outRed`/`outAmber`, `ghost`; props `full`, `small`.
- `Select` — seletor nativo com tipografia, cores, borda e raio do sistema; aceita props nativas e `style` para largura.
- `Badge` — pill (`radius 9999`), 10px/600, `grayLight` por padrão (use `*Light` + cor p/ status).
- `SectionDiv` — label uppercase 10px/700, `letterSpacing .09em`, com barrinha; aceita `count`/`total`.
- `ProgBar` / `AnimBar` — trilho `grayLight`, fill animado; altura 3–4px.
- `AnimNum` — número animado com prefixo `R$`.
- `Breadcrumb`, `InfoTip`, `CollapsibleSection`, `PageEnter`.
- `TouchTargets` / `useTouchTarget()` — no celular, `<TouchTargets on={isMobile}>` dá a `Btn` e `Select` altura mínima
  `TOUCH_TARGET` (44px, `tokens.js`); controles próprios aplicam `...useTouchTarget()`. Fora dele (e no computador) nada muda.
  Usado nas telas de conciliação (fatura e extrato).

## Layout
- Sidebar (desktop) 195px, `surface`, borda à direita; grupos **PRINCIPAL/GESTÃO/CONFIGURAÇÕES** (Planejamento é item de PRINCIPAL, não grupo).
- Mobile: sidebar vira drawer; conteúdo em coluna única; ações em barra/sheet.
- Radius: cards 14 · botões 9 · pills 9999 · inputs ~9–10.
- Espaçamento recorrente: gaps 6–8–10–20; padding de card ~14–16.

## Mood system (`moodV4.jsx`)
Estados `Sereno → Saudável → Atenção → Tenso → Crítico` (verde→amber→vermelho), via
`calcMood(...)`. Usar para tom de alertas/insights (ex.: alerta de capacidade em M3, saúde em M7).

## Como construir uma tela nova
1. Reusar `primitives.jsx` (Card/Btn/Badge/SectionDiv/ProgBar) — não recriar.
2. Título com `PageTitle` dual-font.
3. Cores só do `T`; status com a cor semântica + `*Light` de fundo.
4. Mobile-first: validar a coluna única antes do desktop.
5. Dados reais via `src/api/` (cliente novo por recurso) + camada `dataMode` (live/mock/empty).
6. Contrato em [`fincla-api/docs/FRONTEND_API_GUIDE.md`](../fincla-api/docs/FRONTEND_API_GUIDE.md).
