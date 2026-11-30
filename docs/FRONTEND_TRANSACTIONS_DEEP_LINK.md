# Deep link de Lançamentos (`/transactions`)

**Público:** backend / assistente do WhatsApp (quem monta o link) e quem mexe no contrato de query do SPA.

O assistente envia ao usuário um link para a tela de Lançamentos já filtrada. A allowlist da query vive em
`src/ui/routing/searchContract.js` (chaves `FC`) e `src/ui/routing/finclaRootSearchSchema.js` (validação Zod).

## Formato

```
https://app.fincla.com/transactions?fc_from=YYYY-MM-DD&fc_to=YYYY-MM-DD&fc_type=expense|income&fc_status=paid|to_pay&fc_category=<id ou nome>
```

Todos os parâmetros são opcionais e independentes (exceto o par de datas).

| Parâmetro | Valores | Efeito |
|---|---|---|
| `fc_from`, `fc_to` | `YYYY-MM-DD`, data real de calendário | Período personalizado (inclusivo). **Os dois são obrigatórios juntos** e `fc_from <= fc_to`. |
| `fc_type` | `expense` \| `income` | Filtro Tipo = Despesa / Receita. |
| `fc_status` | `paid` \| `to_pay` | Filtro Situação = Paga / A pagar (`settled=true/false` na API). |
| `fc_category` | **id** da categoria **ou** o nome (`labelPt`); vários **ids** separados por vírgula | Ver abaixo. |

### `fc_category`

O valor é casado primeiro contra o **id** da categoria no catálogo da organização
(`categoryTagsData.categories[].id`) e, se não houver, contra o **nome em português** (`labelPt`, comparação exata,
sensível a maiúsculas/acentos — ex.: `Alimentação`, URL-encoded `Alimenta%C3%A7%C3%A3o`). Um **nome** sem
correspondência no catálogo é usado cru (o catálogo pode não o conhecer); um **id** (UUID) que o catálogo não conhece
(categoria apagada) **não** vira filtro: o link é ignorado e o parâmetro sai da URL, como no caso de vários ids. Aceita qualquer um dos dois; **o backend pode emitir o id (preferível, estável)
ou o nome**. Várias categorias: só ids, separados por vírgula (ids fora do catálogo são descartados).

**O parâmetro fica na URL enquanto o filtro de categoria está ativo** (antes era de uso único e saía da URL depois de
aplicado). Regras:

- Recarregar a página ou colar o endereço reproduz a mesma lista (categoria + período do link).
- Até a categoria do link ser resolvida (catálogo carregando) a lista **não** é pedida: a tela mostra o carregando, nunca
  a lista sem filtro sob o chip.
- Link por **nome** é reescrito para o **id** (replace) assim que o catálogo resolve; ids que não existem no catálogo
  saem do parâmetro (e, se nenhum existir, o parâmetro some).
- Trocar a categoria no filtro atualiza o parâmetro; remover o chip ("×") ou "Limpar tudo" remove o parâmetro.
- Toda escrita na URL é `replace` (não empilha histórico); o "voltar" do navegador sai da tela, não "desfaz" filtros.

## Validação (nunca quebra, nunca mostra dado errado)

- Data inexistente (`2026-02-31`), formato diferente (`2026-10-1`), só uma das pontas, ou `fc_from > fc_to`: **o período inteiro é ignorado** (a tela abre no período padrão do usuário). Nunca se aplica meio período.
- `fc_type` / `fc_status` fora dos valores acima (inclusive outra caixa, `EXPENSE`, ou listas `a,b`): ignorado; os demais parâmetros válidos seguem valendo.
- Chaves desconhecidas são descartadas pelo Zod.

## Comportamento na tela

- Os filtros entram no **estado inicial** da página: a primeira requisição já sai filtrada.
- O período aparece no chip "Período" (rótulo com as datas do intervalo, não "Este mês"), e Tipo/Situação como chips ativos.
- O período do link é **transiente**: não é gravado como período padrão do usuário (mesma regra do `fc_date` do Calendário).
- Os parâmetros ficam na URL enquanto o usuário está na tela (como `fc_date`). Navegar para outra tela pelo menu os descarta (`mergeNavSearch`).
- A página mantém a URL coerente com o filtro, só com `replace`: `fc_category` (ver acima) e, **apenas se o período veio do link**,
  `fc_from`/`fc_to` — mudar o intervalo atualiza o par; escolher um período predefinido (Este mês, Mês anterior…) ou remover o chip do
  período tira o par. Um período escolhido na tela sem link nunca vira parâmetro.
- `fc_type`, `fc_status` e `fc_account` seguem a mesma regra de `fc_category`: ficam na URL enquanto o filtro está ativo; remover o chip ou "Limpar tudo" tira o parâmetro (replace) e recarregar não reaplica o filtro removido.
- A origem de um link na Visão Geral ("Para onde foi", avisos, "Ver todas" de Últimas transações) usa `fc_from`/`fc_to` do período
  selecionado lá (ver `transactionsNavForRange` em `overviewAlertsView.js`).

## Retorno pós-login

Usuário deslogado que abre o link: o SPA guarda `pathname + query` (sessionStorage, `postLoginRedirect.js`), manda para a tela de login e, após autenticar, volta para **a mesma URL com todos os parâmetros** (e não para `/dashboard`).

- Só caminhos internos conhecidos (`/transactions`, `/transactions/:id`, `/profile/:tab`, segmentos autenticados) — nunca URL absoluta, `//host`, `\`, `..`; query com `<`, `>` ou `"` ou acima de 1024 caracteres não é guardada (cai no fallback `/dashboard`).
- Tokens de e-mail (`invite_token`, `reset_token`, `action`+`token`; ver `FRONTEND_AUTH_INVITE_LINKS.md`) ficam fora do prefixo `fc_` e não são afetados: esses fluxos são tratados na raiz `/`, que nunca é um destino de retorno.
- Mantenha o link curto (< 1 KB de query).
