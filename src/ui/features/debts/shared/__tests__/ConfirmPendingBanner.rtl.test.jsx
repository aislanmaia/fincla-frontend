// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmPendingBanner } from "../ConfirmPendingBanner.jsx";
import { T } from "../../../../tokens";

afterEach(cleanup);

const rgb = (hex) => {
  const h = hex.replace("#", "");
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};
const money = (amount) => ({ amount, currency: "BRL" });
const application = {
  movement_id: "mv-1",
  occurred_on: "2026-12-10",
  amount: money("10000.00"),
  if_reduce_term: { remaining: 26, interest_saved: money("7276.18") },
  if_reduce_payment: { installment: money("1486.50"), interest_saved: money("3543.84") },
};

describe("ConfirmPendingBanner · extra 'a confirmar' (A14)", () => {
  const renderBanner = (props = {}) => render(
    <ConfirmPendingBanner kind="prepayment" application={application} currentInstallment={money("1873.47")} nextDueDate="2027-01-10" onResolve={() => {}} {...props} />,
  );

  it("título e pergunta com o mês por extenso e a data da parcela seguinte", () => {
    renderBanner();
    expect(screen.getByText("Pagamento extra de 10/12 · a confirmar")).toBeInTheDocument();
    expect(screen.getByText("Sem saber a escolha do banco, o Fincla considerou “termina antes”. A parcela de janeiro (10/01/2027) veio de quanto?")).toBeInTheDocument();
  });

  it("dois botões: a parcela de hoje = termina antes; a parcela menor = parcela menor; cada um resolve com a escolha", () => {
    const onResolve = vi.fn();
    renderBanner({ onResolve });
    const term = screen.getByRole("button", { name: /R\$ 1\.873,47.*termina antes/ });
    const payment = screen.getByRole("button", { name: /R\$ 1\.486,50.*parcela menor/ });
    fireEvent.click(term);
    expect(onResolve).toHaveBeenLastCalledWith("reduce_term", application);
    fireEvent.click(payment);
    expect(onResolve).toHaveBeenLastCalledWith("reduce_payment", application);
  });

  it("fundo T.amberLight", () => {
    const { container } = renderBanner();
    expect(container.firstChild.style.background).toBe(rgb(T.amberLight));
  });

  it("em espera (pending): botões desabilitados, nada é resolvido de novo", () => {
    const onResolve = vi.fn();
    renderBanner({ onResolve, pending: true });
    const term = screen.getByRole("button", { name: /termina antes/ });
    expect(term).toBeDisabled();
    fireEvent.click(term);
    expect(onResolve).not.toHaveBeenCalled();
  });

  it("R-G1: valor ausente vira “—”, nunca R$ 0,00", () => {
    renderBanner({ currentInstallment: null });
    expect(screen.getByRole("button", { name: /—.*termina antes/ })).toBeInTheDocument();
    expect(screen.queryByText(/R\$ 0,00/)).toBeNull();
  });
});

describe("ConfirmPendingBanner · parcelas que voltaram (D16)", () => {
  it("plural: “2 parcelas a confirmar · R$ 3.746,94” + “Conferir ›”", () => {
    const onResolve = vi.fn();
    render(<ConfirmPendingBanner kind="reopened" count={2} total={money("3746.94")} onResolve={onResolve} />);
    expect(screen.getByText("2 parcelas a confirmar · R$ 3.746,94")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Conferir ›" }));
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  it("singular: “1 parcela a confirmar”", () => {
    render(<ConfirmPendingBanner kind="reopened" count={1} total={money("1873.47")} onResolve={() => {}} />);
    expect(screen.getByText("1 parcela a confirmar · R$ 1.873,47")).toBeInTheDocument();
  });

  it("nenhuma a confirmar: a faixa some", () => {
    const { container } = render(<ConfirmPendingBanner kind="reopened" count={0} total={money("0")} onResolve={() => {}} />);
    expect(container.firstChild).toBeNull();
  });
});
