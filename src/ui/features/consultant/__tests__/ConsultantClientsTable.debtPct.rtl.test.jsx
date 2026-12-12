// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ConsultantClientsTable } from "../ConsultantClientsTable.jsx";

const client = { organization_id: "o1", organization_name: "Org", client_name: "Ana", health: 50, balance: "1.00", savings_pct: 5, debt_pct: 59.1, trend: "flat", last_active: "2026-06-28", patrimonio: "100.00", currency: "BRL" };

afterEach(cleanup);

describe("<ConsultantClientsTable> comprometimento incompleto", () => {
  it("false mostra ≥ com a explicação; true e ausente ficam como antes", () => {
    const { rerender } = render(<ConsultantClientsTable clients={[{ ...client, debt_pct_complete: false }]} />);
    expect(screen.getByText("≥ 59.1%")).toBeInTheDocument();
    expect(screen.getByTitle("Alguma dívida ficou fora da conta (outra moeda ou sem cálculo)")).toBeInTheDocument();
    rerender(<ConsultantClientsTable clients={[{ ...client, debt_pct_complete: true }]} />);
    expect(screen.getByText("59.1%")).toBeInTheDocument();
    rerender(<ConsultantClientsTable clients={[client]} />);
    expect(screen.getByText("59.1%")).toBeInTheDocument();
    expect(screen.queryByText(/≥/)).toBeNull();
  });
});
