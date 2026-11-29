import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";

import { isPlanningArea } from "../features/planning/planningAreas.js";
import { isAuthRouteSegment } from "./appSegments.js";
import { mergeNavSearch } from "./searchContract.js";

/**
 * `navTo(target, opts)` é o despachador de navegação do shell.
 *
 * - `target === "__logout__"`: chama `session.signOut()`, dispara `onSignOutReset`
 *   (cleanup de estado do app que vive no `App()`), e volta para `/`.
 * - Segmentos autenticados (`dashboard`, `transactions`, `cards`, etc.): navega
 *   para a rota correspondente preservando os search params via `mergeNavSearch`.
 * - `opts.cenarioId` é encaminhado para o setter de simulação.
 */
/**
 * Destinos antigos que viraram áreas do hub Planejamento. Os CTAs ainda chamam
 * `navTo("budgets")` etc.; sem este mapa o segmento não é mais rota autenticada e
 * o clique não fazia nada (ex.: "Criar →" do checklist de primeiros passos).
 * Mesmo mapa dos redirects de URL antiga em `finclaRouter.jsx`.
 */
export const LEGACY_PLANNING_TARGETS = { goals: "goals", budgets: "budgets", simulation: "simulator" };

/**
 * `/cards/<segmentos simples>`: só letras, números e hífen, sem `..`, `//`, `%` nem query. Tudo o mais cai no hub.
 * (O destino sai do app; um caminho "livre" abriria qualquer rota, ex.: `/cards/../profile`.)
 */
const CARDS_SUBPATH = /^\/cards(\/[A-Za-z0-9-]+)+$/;
const isCardsSubpath = (path) => typeof path === "string" && CARDS_SUBPATH.test(path);

export function useNavTo({ session, setCenarioId, onSignOutReset }) {
  const navigate = useNavigate();
  return useCallback(
    (target, opts = {}) => {
      if (target === "__logout__") {
        session.signOut();
        onSignOutReset?.();
        navigate({ to: "/", replace: true });
        return;
      }
      if (opts.cenarioId) setCenarioId(opts.cenarioId);
      if (typeof target === "string" && LEGACY_PLANNING_TARGETS[target]) {
        navigate({
          to: `/planning/${LEGACY_PLANNING_TARGETS[target]}`,
          search: (prev) => mergeNavSearch(prev, "planning", opts),
        });
        return;
      }
      if (typeof target === "string" && isAuthRouteSegment(target)) {
        // `planning` é hub com sub-áreas (/planning/$area), como o Perfil. Sem isto
        // o único destino possível é a área default, e um CTA que diz "Simular uma
        // compra" cairia em "Capacidade de Economia".
        const to =
          target === "profile"
            ? "/profile/account"
            : target === "planning" && isPlanningArea(opts.area)
              ? `/planning/${opts.area}`
              // `path` só vale dentro de Cartões: a fatura de um cartão (`/cards/:id/invoices/:ano/:mês`).
              : target === "cards" && isCardsSubpath(opts.path)
                ? opts.path
                : `/${target}`;
        navigate({
          to,
          search: (prev) => mergeNavSearch(prev, target, opts),
        });
      }
    },
    [navigate, session, setCenarioId, onSignOutReset],
  );
}
