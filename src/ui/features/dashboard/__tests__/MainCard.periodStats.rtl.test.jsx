/** @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PeriodStats } from "../MainCard.jsx";

/* jsdom não calcula layout, então o teste prende o ESTILO que impede a quebra (BUG-02):
   o valor de dinheiro nunca parte linha, e a grade do celular se ajusta ao conteúdo. */
const fmt = (n) => `R$ ${Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
const vm = (over = {}) => ({
  isMobile: false,
  fmtAbs: fmt,
  fmtSgn: (n) => `${n < 0 ? "−" : "+"}${fmt(n)}`,
  inc: 0,
  exp: 2980,
  balance: -2980,
  totalsKnown: true,
  periodHasToday: true,
  periodInOneMonth: true,
  statementMonth: "novembro",
  kpiPeriodPhrase: "Novembro",
  isPeriodWithoutActivity: false,
  ...over,
});

afterEach(cleanup);

describe("<PeriodStats> — valor em dinheiro não quebra linha", () => {
  it.each([false, true])("Entrou/Saiu/Resultado com nowrap (isMobile=%s)", (isMobile) => {
    render(<PeriodStats vm={vm({ isMobile })} />);
    expect(screen.getByTestId("overview-entrou")).toHaveStyle({ whiteSpace: "nowrap" });
    expect(screen.getByTestId("overview-saiu")).toHaveStyle({ whiteSpace: "nowrap" });
    const resultado = screen.getByTestId("overview-resultado");
    expect(resultado).toHaveStyle({ whiteSpace: "nowrap" });
    expect(resultado.textContent).toBe("−R$ 2.980,00");
  });

  it("celular: valor em 16px e grade que se ajusta ao conteúdo, sem colunas de 1fr que cortam", () => {
    render(<PeriodStats vm={vm({ isMobile: true })} />);
    expect(screen.getByTestId("overview-saiu")).toHaveStyle({ fontSize: "16px" });
    expect(screen.getByTestId("dashboard-headline-resultado")).toHaveStyle({
      gridTemplateColumns: "repeat(3, auto)",
    });
  });

  it("computador mantém 22px e as três colunas iguais", () => {
    render(<PeriodStats vm={vm()} />);
    expect(screen.getByTestId("overview-saiu")).toHaveStyle({ fontSize: "22px" });
    expect(screen.getByTestId("dashboard-headline-resultado").style.gridTemplateColumns).toContain("minmax(0, 1fr)");
  });
});
