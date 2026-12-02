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
- Tinta: `ink #0F0F0D` · `inkMid #374151` · `inkLight #4B5563` · `inkGhost #646E7C` (texto; WCAG 4.5:1) · `inkFaint #9CA3AF` (só decorativo/inativo, nunca texto).
- Semânticas: `blue #2563EB`, `red #DC2626`, `green #059669`, `amber #D97706`, `purple #7C3AED`
  (cada uma com `*Light` para fundos e `*Bar` para barras).
- Sombras: `sm` (cards), `md` (hover/elevado), `lg` (modais), `dark` (painel dark do login). Sombras da Visão Geral: ver "Escala da Visão Geral".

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

## Escala da Visão Geral (pacote 13a)
Tokens **só acrescentados** (nada existente mudou de valor; `designTokens.test.js` trava os dois lados). Spec: `qa/visao-geral-audit/design/ESCALA.md`.
Escopo: só o grupo Visão Geral. Sidebar, título de página, `Card` padrão, `Btn`, campo e margem do celular **não** mudam aqui (outra issue).
A aplicação nos componentes é do ticket 13b; estes tokens ainda não são usados em tela.

Onde mora cada um:
- `tokens.js`: `T` (cores/sombras novas), `SPACE`, `CARD_PAD`, `RADIUS`, `BAR_H`, `BAR_TODAY_MARK`, `SIZE`, `cardGradient(tone, isMobile)`.
- `typography.js`: `TYPE` (estilos por papel, sem cor) e `MONEY_SIZES` (dinheiro). Todos Geist tabular; sufixo `Mobile` = variante do celular.
- Line-heights não vêm todos da prancha (herdam 1.5 lá): 1.5 texto, 1.2 títulos, 1.6 frase de estado, 1 herói, 1.1 KPI e figura.

### Tabela papel → token (use esta no 13b)
| Papel | Token(s) |
|---|---|
| Frase do estado (topo, computador) | `TYPE.lead` + cor `T.inkLight` (dado em negrito na cor do estado) |
| Rótulo de KPI caixa alta ("SALDO TOTAL") | `TYPE.kpiLabel` / `kpiLabelMobile` + `T.inkLight` |
| Saldo total (herói) | `MONEY_SIZES.hero` / `heroMobile` |
| Entrou · Saiu · Resultado | `MONEY_SIZES.kpi` / `kpiMobile` |
| Figura da gaveta (Gasto, Orçamento, Ainda cabe) | `MONEY_SIZES.figure` |
| Valor em linha de lista | `MONEY_SIZES.row` |
| Título de seção de card | `TYPE.cardTitle` / `cardTitleMobile` |
| Subtítulo dentro da gaveta | `TYPE.drawerSubtitle` |
| Título de gaveta e de modal | `TYPE.drawerTitle` |
| Título de folha (celular) | `TYPE.sheetTitle` |
| Nome em linha (transação, gatilho do período) | `TYPE.rowName` |
| Texto de linha (aviso, conta) | `TYPE.rowText` (folha do celular: `rowTextSheet`) |
| Meta de linha, selo do gatilho | `TYPE.rowMeta` + `T.inkGhost` |
| Texto de apoio / nota | `TYPE.support` / `TYPE.note` + `T.inkLight` |
| Link de ação | `TYPE.link` + `T.blue`, hover `T.blueDeep` + sublinhado |
| Etiqueta de veredito | `TYPE.verdict`; Bom `greenLight`/`greenDeep`, Atenção `amberLight`/`amberInk`, Urgente `redLight`/`redDeep` |
| Etiqueta de estado do saldo | `TYPE.stateTag`; bolinha em `red`/`amber`/`green` |
| Rótulo de grupo na gaveta ("URGENTE · 1") | `TYPE.groupLabel` (12/700, maiúsculas) + `T.inkLight` |
| Balão do ritmo | `TYPE.bubble`, fundo `T.redDeep`/`T.amberDeep`/`T.greenDeep` conforme o tom, texto branco, sombra `T.pop`, raio `RADIUS.controlSm` |
| Balão "previsto" | `TYPE.bubbleForecast`, fundo `T.grayLight`, borda `T.border`, texto `T.inkLight`, sem sombra |
| Dica do "?" | `TYPE.tip`, fundo `T.ink`, texto `T.darkText`, largura `SIZE.tipWidth`, raio `RADIUS.control`, sombra `T.pop` |
| Chip de cartão (faturas) | altura `SIZE.cardChipHeight` (celular: `cardChipHeightMobile`), raio `RADIUS.chip`, rótulo `TYPE.chipLabel`, valor `TYPE.chipValue` |
| Gatilho do período | `SIZE.periodTriggerWidth` x `periodTriggerHeight`, raio `RADIUS.chip` |
| Painel do seletor (dropdown) | sombra `T.panel`, raio `RADIUS.panel` |
| Opção escolhida no seletor | fundo `T.blueLight`, texto `T.blueDeep` |
| Trilho do segmentado e de barras | `T.grayLight` (nos dois tamanhos de tela) |
| Gaveta | sombra `T.drawer`, raio `RADIUS.drawer`, véu `T.scrim` |
| Folha (celular) | sombra `T.sheet`, raio `RADIUS.sheet`, véu `T.scrim` |
| Modal | raio `RADIUS.modal`, véu `T.scrim`, sombra `T.drawer` (reusa a da gaveta; sem token novo) |
| Card da Visão Geral | raio `RADIUS.card`, padding `CARD_PAD.desktop` / `mobile`, sem sombra |
| Card principal | `CARD_PAD.main` (celular: `mainMobile`); fundo `cardGradient(T.gradGreen\|gradAmber\|gradRed, isMobile)` (parada 55%) |
| Barra de progresso | fatura `BAR_H.invoice` (6); categoria `BAR_H.category` (8); renda `BAR_H.income` (10), celular `incomeMobile` (8); trilho `RADIUS.pill`; marca de hoje `BAR_TODAY_MARK` |
| Cor da conta/cartão (quadradinho 8x8) | `RADIUS.swatch` |
| Espaçamento (gap, padding) | `SPACE[n]` com n em 2 4 6 8 10 12 14 16 20 24 28 |

Decisões do Owner (29/11): degradê verde `#E6F5EC`, âmbar `#FCEFD2`, parada em 55% para todos. O vermelho `#FBE3E3` vem da prancha final (não é decisão do Owner).
Fora desta escala (outras issues): sidebar, título de página, `Card`/`Btn`/campo padrão, margem lateral do celular, barra inferior.

## Tokens do épico Cartões (FE-F01)
Só acrescentados (nenhum token existente mudou de valor). Lista e valores: SPEC §2.1-B do épico Cartões (`qa/cartoes-SPEC.md`).
- `tokens.js`: `T.scrimDeep`, `T.teal/tealBar/tealDeep`, `T.purpleNight`, `T.purpleSoft` (mesmo hex de `darkPurple` de propósito, T134), `T.redBorder`, `T.blueBorder`, `T.lift`; `RADIUS.walletCard/barTop/barTopSm/barTopXs/sm`; `BAR_H.split/thin`; `SIZE.*` (swatch, donut, drawerW, dialog, parcelChart, miniChart...); `CONTROL_H`, `PILL_PAD`, `WALLET`, `LAYOUT`, `OPACITY`, `SHOWCASE`, `ON_DARK`, `MOTION`.
- `typography.js`: `TYPE.largeTitle/button*/emptyTitle*/tab/input/inputMobile/navAction/tableHead/caption*/axisLabel*/chartAxis*`, `MONEY_SIZES.metric/display/invoice`, `WALLET_TYPE`. Line-height 1.5 (títulos 1.2; dinheiro grande 1.1/1.05).
- Funções para cor vinda do dado (cartão/categoria; cor nula → `T.categoryNeutral`):
  - `colorTone(cor, "strong"|"mid"|"light"|"faint"|"tint")`: texto sempre em `strong` (>= 4,5:1 sobre `T.surface`); fundo de pílula/categoria escolhida em `tint`; `T.ink` passa de 4,5:1 sobre `tint`.
  - `cardArtGradient(cor)`: degradê 135° da cor do cartão (lado claro) ao tom escuro derivado.
  - `ringGlow(cor)`: brilho do hover (45% da cor).
- `MOTION`: `duration.d120..d700`, `ease.{easeOut,spring,inOut,pop,exit,sheet}`, `holdMs`, `dragPx`, `swipePx`, `wheelMs`, `stagger`.
- `npm run check:tokens` varre também `features/{cards,cardHome,cardDetail,cardTransactions,cardCommitments}`; pasta de Cartões que ainda não existe é pulada em silêncio.

## Componentes base (de `primitives.jsx`) — use sempre estes
- `Card` — `borderRadius 14`, `border 1px T.border`, `boxShadow T.sm`; hover (se clicável) → `md` + `translateY(-1px)`.
- `Btn` — `borderRadius 9`, `border 1.5px`; variantes: `dark` (CTA primário), `blue` (seleção/ação contextual), `outGray` (default),
  `outPurp`/`outRed`/`outAmber`, `ghost`; props `full`, `small`.
- `Select` — seletor nativo com tipografia, cores, borda e raio do sistema; aceita props nativas e `style` para largura.
- `Badge` — pill (`radius 9999`), 10px/600, `grayLight` por padrão (use `*Light` + cor p/ status).
- `SectionDiv` — label uppercase 10px/700, `letterSpacing .09em`, com barrinha; aceita `count`/`total`.
- `ProgBar` / `AnimBar` — trilho `grayLight`, fill animado; altura 3–4px (barras da Visão Geral: `BAR_H`, 6/8/10).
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
