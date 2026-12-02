/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { T } from "../../../../tokens.js";
import { toInvoice } from "../../model/invoiceStatus.js";
import { ReconcileStatus } from "../ReconcileStatus.jsx";

const TODAY = "2026-11-27";
const raw = (o) => ({ year: 2026, month: 11, status: "open", is_overdue: false, days_overdue: 0, closing_date: "2026-11-30", due_date: "2026-12-07", paid_date: null, total_amount: "1638.25", items_count: 9, ...o });
const INVOICES = {
  open: toInvoice(raw({}), "BRL", { today: TODAY }),
  closed: toInvoice(raw({ closing_date: "2026-11-10", due_date: "2026-12-02", total_amount: "1165.18" }), "BRL", { today: TODAY }),
  overdue: toInvoice(raw({ closing_date: "2026-11-10", is_overdue: true, days_overdue: 10, due_date: "2026-11-17", total_amount: "315.76" }), "BRL", { today: TODAY }),
  paid: toInvoice(raw({ status: "paid", closing_date: "2026-10-30", paid_date: "2026-11-07", month: 10 }), "BRL", { today: TODAY }),
  noValue: toInvoice(raw({ closing_date: "2026-11-10", total_amount: "0.00" }), "BRL", { today: TODAY }),
};
const AT = "2026-11-26T15:00:00Z"; // 26/11 em qualquer fuso razoável
const REC = {
  nunca: null,
  ok: { concluded_at: AT, final_difference: { amount: "0.00", currency: "BRL" } },
  diferenca: { concluded_at: AT, final_difference: { amount: "-12.34", currency: "BRL" } },
  semValor: { concluded_at: AT, final_difference: null },
};
const flat = (node) => node.textContent.replace(/\s+/g, " ").trim();

function setup({ invoice = "closed", rec = "nunca", can = true, isMobile = false, ...rest } = {}) {
  const onReconcile = vi.fn();
  const onSeeDifference = vi.fn();
  const view = render(
    <ReconcileStatus invoice={INVOICES[invoice]} lastReconciliation={REC[rec]} canReconcile={can} isMobile={isMobile} today={TODAY}
      onReconcile={onReconcile} onSeeDifference={onSeeDifference} {...rest} />,
  );
  return { onReconcile, onSeeDifference, ...view };
}
const BUTTON = "Conferir com a fatura do banco";

afterEach(cleanup);

describe("ReconcileStatus: nunca conferida", () => {
  it("aberta, dono ou consultor: só o link 'Conferir com a fatura do banco ›' (FA.05), sem aviso", async () => {
    const { onReconcile } = setup({ invoice: "open" });
    expect(screen.queryByText(/A fatura fechou/)).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: `${BUTTON} ›` }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it.each(["closed", "overdue"])("%s, N66: aviso 'A fatura fechou.' + botão do texto cheio no computador", async (invoice) => {
    const { onReconcile, container } = setup({ invoice });
    expect(flat(container)).toContain("A fatura fechou. Confira com a fatura do banco antes de pagar.");
    await userEvent.setup().click(screen.getByRole("button", { name: BUTTON }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it("no celular o botão do aviso se chama 'Conferir' (FC.05)", () => {
    setup({ invoice: "overdue", isMobile: true });
    expect(screen.getByRole("button", { name: "Conferir" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
  });

  it("o aviso é azul-claro com texto azul-fundo (TI.48a)", () => {
    setup({ invoice: "closed" });
    const notice = screen.getByText(/A fatura fechou\./).closest("[data-testid='reconcile-notice']");
    expect(notice).toHaveStyle({ background: T.blueLight, color: T.blueDeep });
  });

  it.each(["open", "closed", "overdue"])("outro papel (%s): nada na tela, nem aviso, nem botão, nem link", (invoice) => {
    const { container } = setup({ invoice, can: false });
    expect(container).toBeEmptyDOMElement();
  });

  it("fechada sem valor a pagar (total 0) e fatura paga sem conferência: nada", () => {
    expect(setup({ invoice: "noValue" }).container).toBeEmptyDOMElement();
    cleanup();
    expect(setup({ invoice: "paid" }).container).toBeEmptyDOMElement();
  });

  it("cartão arquivado: nada, em qualquer situação", () => {
    expect(setup({ invoice: "closed", archived: true }).container).toBeEmptyDOMElement();
    cleanup();
    expect(setup({ invoice: "open", archived: true }).container).toBeEmptyDOMElement();
  });
});

describe("ReconcileStatus: conferida (N65)", () => {
  it.each(["open", "closed", "overdue", "paid"])("ok em fatura %s: selo verde '✓ Conferida…' que é botão e abre nova conferência", async (invoice) => {
    const { onReconcile } = setup({ invoice, rec: "ok" });
    const seal = screen.getByRole("button", { name: /^Conferir novamente a fatura de (outubro|novembro)$/ });
    expect(flat(seal)).toBe("✓ Conferida com a fatura do banco em 26/11");
    expect(seal).toHaveStyle({ color: T.greenDeep });
    expect(screen.queryByText(/A fatura fechou/)).toBeNull();
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    await userEvent.setup().click(seal);
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it("sem-valor: mesma linha SEM o ✓, em T.inkMid, também botão", () => {
    setup({ invoice: "closed", rec: "semValor" });
    const seal = screen.getByRole("button", { name: "Conferir novamente a fatura de novembro" });
    expect(flat(seal)).toBe("Conferida com a fatura do banco em 26/11");
    expect(seal).toHaveStyle({ color: T.inkMid });
  });

  it("diferença: '⚠ Diferença de R$ 12,34 …' em âmbar (valor absoluto) e o link 'Ver diferença'", async () => {
    const { onSeeDifference, onReconcile, container } = setup({ invoice: "closed", rec: "diferenca" });
    expect(flat(container).replace(/\s/g, " ")).toContain("⚠ Diferença de R$ 12,34 com a fatura do banco · conferida em 26/11");
    expect(screen.getByText(/Diferença de/).closest("button")).toHaveStyle({ color: T.amberDeep });
    const link = screen.getByRole("button", { name: "Ver diferença" });
    expect(link).toHaveStyle({ color: T.blue });
    await userEvent.setup().click(link);
    expect(onSeeDifference).toHaveBeenCalledTimes(1);
    expect(onReconcile).not.toHaveBeenCalled();
  });

  it.each(["ok", "semValor", "diferenca"])("outro papel (%s): o selo aparece como TEXTO, sem botão e sem 'Ver diferença'", (rec) => {
    const { container } = setup({ invoice: "closed", rec, can: false });
    expect(flat(container)).toMatch(/Conferida com a fatura do banco em 26\/11|Diferença de R\$ 12,34/);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByText("Ver diferença")).toBeNull();
  });

  it("a conferência mais recente manda: a moeda é a do próprio valor e o sinal da diferença some", () => {
    setup({ invoice: "closed", rec: "diferenca" });
    expect(document.body.textContent).not.toContain("-12,34");
  });

  it("cartão arquivado: nada, mesmo conferida", () => {
    expect(setup({ invoice: "closed", rec: "ok", archived: true }).container).toBeEmptyDOMElement();
  });

  it("no celular o selo mede 28 visíveis e tem alvo de 44 (8 de área de toque em cima e embaixo, sem mexer no layout)", () => {
    setup({ invoice: "closed", rec: "ok", isMobile: true });
    const seal = screen.getByRole("button", { name: /Conferir novamente/ });
    expect(seal).toHaveStyle({ minHeight: "28px", paddingTop: "8px", paddingBottom: "8px", marginTop: "-8px", marginBottom: "-8px" });
  });

  it("no computador o selo mede 28 e não ganha área extra", () => {
    setup({ invoice: "closed", rec: "ok" });
    expect(screen.getByRole("button", { name: /Conferir novamente/ })).toHaveStyle({ minHeight: "28px", paddingTop: "0px", marginTop: "0px" });
  });
});
