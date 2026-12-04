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
  if (rest.recAbsent) { delete rest.recAbsent; return setupAbsent({ invoice, can, isMobile, ...rest }); }
  const onReconcile = vi.fn();
  const onSeeDifference = vi.fn();
  const view = render(
    <ReconcileStatus invoice={INVOICES[invoice]} lastReconciliation={REC[rec]} canReconcile={can} isMobile={isMobile} today={TODAY}
      onReconcile={onReconcile} onSeeDifference={onSeeDifference} {...rest} />,
  );
  return { onReconcile, onSeeDifference, ...view };
}
function setupAbsent({ invoice, can, isMobile, ...rest }) {
  const onReconcile = vi.fn();
  const view = render(<ReconcileStatus invoice={INVOICES[invoice]} canReconcile={can} isMobile={isMobile} today={TODAY} onReconcile={onReconcile} {...rest} />);
  return { onReconcile, ...view };
}
const BUTTON = "Conciliar com a fatura do banco";
const PAID = <button type="button">Marcar como paga</button>;

afterEach(cleanup);

describe("ReconcileStatus: nunca conferida", () => {
  it("aberta, dono ou consultor: só o link 'Conciliar com a fatura do banco ›' (FA.05), sem aviso", async () => {
    const { onReconcile } = setup({ invoice: "open" });
    expect(screen.queryByText(/A fatura fechou/)).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: `${BUTTON} ›` }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it.each(["closed", "overdue"])("%s, N66: aviso 'A fatura fechou.' + botão do texto cheio no computador", async (invoice) => {
    const { onReconcile, container } = setup({ invoice });
    expect(flat(container)).toContain("A fatura fechou. Concilie com a fatura do banco antes de pagar.");
    await userEvent.setup().click(screen.getByRole("button", { name: BUTTON }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it("no celular o botão do aviso se chama 'Conciliar fatura' (FC.05)", () => {
    setup({ invoice: "overdue", isMobile: true });
    expect(screen.getByRole("button", { name: "Conciliar fatura" })).toBeInTheDocument();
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
    const seal = screen.getByRole("button", { name: /^Conciliar novamente a fatura de (outubro|novembro)$/ });
    expect(flat(seal)).toBe("✓ Conciliada com a fatura do banco em 26/11");
    expect(seal).toHaveStyle({ color: T.greenDeep });
    expect(screen.queryByText(/A fatura fechou/)).toBeNull();
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    await userEvent.setup().click(seal);
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it("sem-valor: mesma linha SEM o ✓, em T.inkMid, também botão", () => {
    setup({ invoice: "closed", rec: "semValor" });
    const seal = screen.getByRole("button", { name: "Conciliar novamente a fatura de novembro" });
    expect(flat(seal)).toBe("Conciliada com a fatura do banco em 26/11");
    expect(seal).toHaveStyle({ color: T.inkMid });
  });

  it("diferença: '⚠ Diferença de R$ 12,34 …' em âmbar (valor absoluto) e o link 'Ver diferença'", async () => {
    const { onSeeDifference, onReconcile, container } = setup({ invoice: "closed", rec: "diferenca" });
    expect(flat(container).replace(/\s/g, " ")).toContain("⚠ Diferença de R$ 12,34 com a fatura do banco · conciliada em 26/11");
    expect(screen.getByText(/Diferença de/).closest("button")).toHaveStyle({ color: T.amberDeep });
    const link = screen.getByRole("button", { name: "Ver diferença" });
    expect(link).toHaveStyle({ color: T.blue });
    await userEvent.setup().click(link);
    expect(onSeeDifference).toHaveBeenCalledTimes(1);
    expect(onReconcile).not.toHaveBeenCalled();
  });

  it.each(["ok", "semValor", "diferenca"])("outro papel (%s): o selo aparece como TEXTO, sem botão e sem 'Ver diferença'", (rec) => {
    const { container } = setup({ invoice: "closed", rec, can: false });
    expect(flat(container)).toMatch(/Conciliada com a fatura do banco em 26\/11|Diferença de R\$ 12,34/);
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
    const seal = screen.getByRole("button", { name: /Conciliar novamente/ });
    expect(seal).toHaveStyle({ minHeight: "28px", paddingTop: "8px", paddingBottom: "8px", marginTop: "-8px", marginBottom: "-8px" });
  });

  it("no computador o selo mede 28 e não ganha área extra", () => {
    setup({ invoice: "closed", rec: "ok" });
    expect(screen.getByRole("button", { name: /Conciliar novamente/ })).toHaveStyle({ minHeight: "28px", paddingTop: "0px", marginTop: "0px" });
  });
});

describe("ReconcileStatus: last_reconciliation ausente (§5)", () => {
  it("fechada sem o campo: sem aviso, sem selo, só o link 'Conciliar…›'", () => {
    const { container } = setup({ invoice: "closed", recAbsent: true });
    expect(flat(container)).not.toMatch(/A fatura fechou|Conferida|Diferença/);
    expect(screen.getByRole("button", { name: `${BUTTON} ›` })).toBeInTheDocument();
  });
});

describe("ReconcileStatus: pairedAction ('Marcar como paga' ao lado, FC.05 / TI.57 / FA.06 / TI.48b)", () => {
  it("celular: grade 1fr 1fr gap 8 com 'Conciliar fatura' e a ação vizinha, botões de 44", () => {
    setup({ invoice: "closed", isMobile: true, pairedAction: PAID });
    const row = screen.getByTestId("reconcile-actions");
    expect(row).toHaveStyle({ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" });
    expect([...row.children].map((c) => c.textContent)).toEqual(["Conciliar fatura", "Marcar como paga"]);
    expect(screen.getByRole("button", { name: "Conciliar fatura" })).toHaveStyle({ height: "44px", width: "100%" });
  });
  it("celular, já conferida: a ação vizinha sozinha, largura toda", () => {
    setup({ invoice: "closed", rec: "ok", isMobile: true, pairedAction: PAID });
    const row = screen.getByTestId("reconcile-actions");
    expect(row).toHaveStyle({ gridTemplateColumns: "1fr" });
    expect([...row.children].map((c) => c.textContent)).toEqual(["Marcar como paga"]);
  });
  it("computador dentro do cartão (FA.06): linha à direita, 'Conciliar fatura' é Btn de 40", () => {
    setup({ invoice: "closed", pairedAction: PAID });
    const row = screen.getByTestId("reconcile-actions");
    expect(row).toHaveStyle({ display: "flex", justifyContent: "flex-end", gap: "8px" });
    expect([...row.children].map((c) => c.textContent)).toEqual([BUTTON, "Marcar como paga"]);
    expect(screen.getByRole("button", { name: BUTTON })).toHaveStyle({ height: "40px" });
  });
  it("computador na tela inicial (TI.48b, surface home): 'Conciliar fatura' de 44", () => {
    setup({ invoice: "closed", surface: "home", pairedAction: PAID });
    expect(screen.getByRole("button", { name: BUTTON })).toHaveStyle({ height: "44px" });
  });
  it("sem pairedAction não há linha vizinha de ação extra", () => {
    setup({ invoice: "closed" });
    expect(screen.getByTestId("reconcile-actions").children).toHaveLength(1);
  });
});

describe("ReconcileStatus: ícone do aviso (FC.05a / TI.57 / FA.06a)", () => {
  it("celular: 16, alinhado ao topo", () => {
    const { container } = setup({ invoice: "closed", isMobile: true });
    const icon = container.querySelector('[data-testid="reconcile-notice"] svg');
    expect(icon.getAttribute("width")).toBe("16");
    expect(screen.getByTestId("reconcile-notice")).toHaveStyle({ alignItems: "flex-start" });
  });
  it("computador: 13, centralizado", () => {
    const { container } = setup({ invoice: "closed" });
    expect(container.querySelector('[data-testid="reconcile-notice"] svg').getAttribute("width")).toBe("13");
    expect(screen.getByTestId("reconcile-notice")).toHaveStyle({ alignItems: "center" });
  });
});

describe("ReconcileStatus: ordem na fatura conferida (TI.48, FC.05, FA.06; ConferirEscolhido quadro 3)", () => {
  it.each([["celular", true], ["computador", false]])("%s: selo em cima, a ação vizinha embaixo", (_n, isMobile) => {
    setup({ invoice: "closed", rec: "ok", isMobile, pairedAction: PAID });
    const seal = screen.getByRole("button", { name: /Conciliar novamente/ });
    const actions = screen.getByTestId("reconcile-actions");
    expect(seal.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("com diferença: selo e 'Ver diferença' também ficam antes da ação", () => {
    setup({ invoice: "closed", rec: "diferenca", pairedAction: PAID });
    const link = screen.getByRole("button", { name: "Ver diferença" });
    expect(link.compareDocumentPosition(screen.getByTestId("reconcile-actions")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
