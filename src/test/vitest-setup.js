import { configure } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { clearSkeletonMemory } from "../ui/features/dashboard/useSkeletonGate.js";

/* O cache "ao voltar" da Visão Geral é de módulo: sem zerar, um teste herdaria os dados do anterior.
 *
 * O import é DINÂMICO de propósito: `dashboardCache` importa `api/creditCards` (que importa `api/client`), e um import
 * estático aqui roda ANTES do `vi.mock("…/api/client")` de cada arquivo de teste — o módulo da API ficava guardado
 * com o axios REAL e o mock do teste não o alcançava ("Network Error" em NovaTransacaoModal.rtl.test.jsx). Importando
 * no `afterEach`, o módulo já nasce sob os mocks do arquivo. */
afterEach(async () => {
  const { clearDashboardCache } = await import("../ui/features/dashboard/dashboardCache.js");
  clearDashboardCache();
  clearSkeletonMemory();
});

/* O `testTimeout` do Vitest (45 s, em `vite.config.ts`) NÃO governa sozinho.
 *
 * `findBy*` e `waitFor` têm orçamento próprio na RTL — `asyncUtilTimeout`, 1 s
 * por padrão —, e é ele que decide primeiro. Só `TransacoesPage.rtl.test.jsx`
 * faz 37 chamadas dessas. Com a suíte disputando o pool, um
 * `findByText` que precisa de mais de 1 s de laço de eventos falha com "Unable
 * to find element" enquanto o orçamento do teste mal foi tocado — a mesma
 * falha que migra de arquivo entre execuções, vindo de um teto que subir o
 * `testTimeout` não alcança.
 *
 * 5 s: alto o bastante para a espera atravessar um pico de disputa, baixo o
 * bastante para um seletor de fato errado ainda falhar rápido — que é o valor
 * de um `findBy` sobre um `getBy`. */
configure({ asyncUtilTimeout: 5_000 });

/* jsdom não implementa `Element.prototype.scrollIntoView`. Telas que rolam até
 * uma confirmação dentro de um `requestAnimationFrame` (ex.: a sanfona mobile de
 * Transações) lançavam "scrollIntoView is not a function" depois do teste,
 * como erro não tratado que derruba o código de saída do Vitest. */
if (typeof Element !== "undefined" && typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}
