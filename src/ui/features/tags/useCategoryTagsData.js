import { useEffect, useMemo, useState } from "react";
import {
  formatTagsApiError,
  mapCategoryCatalogForUi,
} from "../../data/tagsAdapter.js";
import { getCategoryCatalog } from "../../../api/tags";
import { APP_UI_LOCALE } from "../../appLocale.js";

const EMPTY_STATE = {
  isLoading: false,
  error: "",
  options: [],
  categories: [],
};

export function useCategoryTagsData({ organizationId, transactionType = "expense", enabled = true }) {
  /* Com o hook ligado, o primeiro render JÁ é "carregando". Começar em "parado e vazio" deixava
     quem lê o catálogo no mesmo commit (o deep link da Visão Geral em /transactions) concluir que
     a categoria não existe, cair no nome cru e limpar a URL antes de o catálogo chegar. */
  const [state, setState] = useState(() =>
    enabled && organizationId ? { ...EMPTY_STATE, isLoading: true } : EMPTY_STATE,
  );

  useEffect(() => {
    if (!enabled || !organizationId) {
      setState(EMPTY_STATE);
      return;
    }

    let cancelled = false;
    setState((current) => ({
      ...current,
      isLoading: true,
      error: "",
    }));

    getCategoryCatalog(organizationId, transactionType, APP_UI_LOCALE)
      .then((response) => {
        if (cancelled) return;
        const categories = mapCategoryCatalogForUi(response.categories ?? []);
        setState({
          isLoading: false,
          error: "",
          categories,
          options: categories.map((category) => category.labelPt),
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setState({
          isLoading: false,
          error: formatTagsApiError(error),
          options: [],
          categories: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, organizationId, transactionType]);

  return useMemo(() => state, [state]);
}
