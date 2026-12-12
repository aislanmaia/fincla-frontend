// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// O renderer do PDF não roda no jsdom: as primitivas viram elementos de DOM para ler o conteúdo do documento.
vi.mock("@react-pdf/renderer", () => {
  const box = (tag) => ({ children }) => React.createElement(tag, null, children);
  return {
    Document: box("div"),
    Page: box("div"),
    View: box("div"),
    Text: box("span"),
    StyleSheet: { create: (s) => s },
  };
});

import { ConsultantReportDoc } from "../ConsultantReportPdf.jsx";

afterEach(cleanup);

const debts = (over = {}) => ({
  totalDebt: 300,
  totalLoansDebt: 1000,
  totalDebtWithLoans: 1300,
  loansComplete: true,
  hasLoansFields: true,
  loansByClient: [],
  ...over,
});

const render_ = (d, extra = {}) => render(<ConsultantReportDoc data={{ debts: d, cardDebtCurrency: "BRL", cardDebt: d?.totalDebt, ...extra }} />);

const section = () => screen.getByText("Dívidas", { selector: "span" }).parentElement;

describe("PDF da carteira: seção Dívidas", () => {
  it("shows the breakdown line and one row per client with the situation", () => {
    render_(
      debts({
        loansByClient: [
          { organization_id: "a", client_name: "Ana Souza", loans_debt: 800, loans_complete: true, late_installments: 2 },
          { organization_id: "b", client_name: "Beto Lima", loans_debt: 200, loans_complete: true, late_installments: 0 },
          { organization_id: "c", client_name: "Caio Reis", loans_debt: 100, loans_complete: true, late_installments: 1 },
        ],
      }),
    );
    const s = within(section());
    expect(s.getByText(/Dívidas\s+R\$\s*1\.000 · Cartões\s+R\$\s*300 · Total\s+R\$\s*1\.300/)).toBeInTheDocument();
    expect(s.getByText("Cliente")).toBeInTheDocument();
    expect(s.getByText("Quanto deve")).toBeInTheDocument();
    expect(s.getByText("Ana Souza")).toBeInTheDocument();
    expect(s.getByText("2 parcelas atrasadas")).toBeInTheDocument();
    expect(s.getByText("1 parcela atrasada")).toBeInTheDocument();
    expect(s.getByText("Em dia")).toBeInTheDocument();
  });

  it("writes an unknown total as a dash (never zero) and a floor with the ≥ prefix", () => {
    render_(
      debts({
        loansByClient: [
          { organization_id: "a", client_name: "Ana Souza", loans_debt: 500, loans_complete: false, late_installments: 0 },
          { organization_id: "b", client_name: "Beto Lima", loans_debt: null, loans_complete: false, late_installments: 0 },
        ],
      }),
    );
    const s = within(section());
    expect(s.getByText(/^≥\s+R\$\s*500/)).toBeInTheDocument();
    expect(s.getAllByText("Conta incompleta")).toHaveLength(2);
    const beto = s.getByText("Beto Lima").parentElement;
    expect(within(beto).getByText("—")).toBeInTheDocument();
    expect(within(beto).queryByText(/R\$\s*0/)).toBeNull();
  });

  it("keeps the ≥ on the breakdown line when the debts account is incomplete", () => {
    render_(debts({ loansComplete: false, loansByClient: null }));
    expect(within(section()).queryByText("Nenhuma dívida ativa na carteira.")).toBeNull();
    expect(within(section()).getByText(/Dívidas\s+≥\s+R\$\s*1\.000 · Cartões\s+R\$\s*300 · Total\s+≥\s+R\$\s*1\.300/)).toBeInTheDocument();
  });

  it("says so when the portfolio has no active debt", () => {
    render_(debts({ loansByClient: [] }));
    expect(within(section()).getByText("Nenhuma dívida ativa na carteira.")).toBeInTheDocument();
    expect(within(section()).queryByText("Quanto deve")).toBeNull();
  });

  it("a failed read (null) says so and NEVER claims there is no debt", () => {
    render_(debts({ loansComplete: false, loansByClient: null }));
    const s = within(section());
    expect(s.getByText("Não foi possível ler as dívidas dos clientes.")).toBeInTheDocument();
    expect(s.queryByText("Nenhuma dívida ativa na carteira.")).toBeNull();
    expect(s.queryByText("Quanto deve")).toBeNull();
  });

  it("omits the table on an old API (no loans_by_client) and keeps the first line", () => {
    render_(debts({ loansByClient: undefined }));
    const s = within(section());
    expect(s.queryByText("Não foi possível ler as dívidas dos clientes.")).toBeNull();
    expect(s.getByText(/Dívidas\s+R\$\s*1\.000 · Cartões/)).toBeInTheDocument();
    expect(s.queryByText("Quanto deve")).toBeNull();
    expect(s.queryByText("Nenhuma dívida ativa na carteira.")).toBeNull();
  });

  it("an older API with no debts fields at all still renders the section with the cards only", () => {
    render_({ totalDebt: 300, hasLoansFields: false });
    expect(within(section()).getByText(/Cartões\s+R\$\s*300/)).toBeInTheDocument();
  });
});
