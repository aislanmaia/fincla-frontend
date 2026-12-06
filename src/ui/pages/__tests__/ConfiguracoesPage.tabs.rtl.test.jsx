// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
let pathname = "/profile/account";
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useRouterState: ({ select }) => select({ location: { pathname } }),
}));
vi.mock("../../features/subscription/BillingPanel.jsx", () => ({ BillingPanel: () => <div>billing-panel-content</div> }));

import { ConfiguracoesPage } from "../ConfiguracoesPage.jsx";

const user = { first_name: "Ana", last_name: "Lima", email: "ana@x.com", role: "owner", subscription: { plan: "pro" } };
const open = (path, props = {}) => {
  pathname = path;
  return render(<ConfiguracoesPage onNav={() => {}} currentUser={user} {...props} />);
};
const tabs = () => screen.getAllByRole("tab").map((t) => t.textContent);
const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
// Section names in DOM order. Every card opens with its own header, so the section is named by aria-label
// (an outer h2 would show each title twice).
const sectionTitles = () => [...document.querySelectorAll("section[id^='profile-section-']")]
  .map((s) => s.getAttribute("aria-label"));

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("ConfiguracoesPage: four tabs", () => {
  it("desktop: PageTitle, 4 underline tabs, no grouped sub-nav", () => {
    open("/profile/account");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Meu Perfil");
    expect(tabs()).toEqual(["Conta", "Organização", "Integrações", "Plano"]);
    expect(screen.getByRole("tab", { name: "Conta" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Workspace")).toBeNull();
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();
  });

  it("each tab stacks its sections, each under an h2, in order", () => {
    const { unmount } = open("/profile/account");
    expect(sectionTitles()).toEqual(["Meu Perfil", "Segurança"]);
    // No section title shown twice (outer h2 + the card's own header).
    expect(headings().filter((h) => h === "Segurança")).toHaveLength(1);
    unmount();
    const org = open("/profile/organization");
    expect(sectionTitles()).toEqual(["Organização", "Membros"]);
    expect(headings().filter((h) => h === "Organização")).toHaveLength(1);
    org.unmount();
    const integ = open("/profile/integrations");
    expect(sectionTitles()).toEqual(["Assistente WhatsApp", "Apps de IA"]);
    integ.unmount();
    open("/profile/billing");
    expect(sectionTitles()).toEqual(["Assinatura"]);
    expect(document.querySelectorAll("section[id^='profile-section-'] > h2")).toHaveLength(0);
  });

  it("sections keep their existing content (smoke)", () => {
    const a = open("/profile/account");
    expect(screen.getByText("Informações da conta")).toBeInTheDocument();
    expect(screen.getAllByText("ana@x.com").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Sair da conta/ })).toBeInTheDocument();
    a.unmount();
    const o = open("/profile/organization");
    expect(screen.getByText("Gerencie seu espaço de trabalho")).toBeInTheDocument();
    o.unmount();
    const i = open("/profile/integrations");
    expect(screen.getByText("Números autorizados")).toBeInTheDocument();
    i.unmount();
    open("/profile/billing");
    expect(screen.getByText("billing-panel-content")).toBeInTheDocument();
  });

  it("clicking a tab pushes the tab's route (history entry, not replace)", () => {
    open("/profile/account");
    fireEvent.click(screen.getByRole("tab", { name: "Plano" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/profile/billing" });
    expect(navigate.mock.calls[0][0].replace).toBeUndefined();
  });

  it("keyboard: arrows wrap, Home/End jump, only the selected tab is tabbable", () => {
    open("/profile/account");
    const list = screen.getByRole("tablist");
    expect(screen.getByRole("tab", { name: "Organização" })).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(navigate).toHaveBeenLastCalledWith({ to: "/profile/organization" });
    fireEvent.keyDown(list, { key: "ArrowLeft" });
    expect(navigate).toHaveBeenLastCalledWith({ to: "/profile/billing" });
    fireEvent.keyDown(list, { key: "End" });
    expect(navigate).toHaveBeenLastCalledWith({ to: "/profile/billing" });
    fireEvent.keyDown(list, { key: "Home" });
    expect(navigate).toHaveBeenLastCalledWith({ to: "/profile/account" });
  });

  it.each([
    ["/profile/security", "Conta", "profile-section-seguranca"],
    ["/profile/members", "Organização", "profile-section-membros"],
    ["/profile/whatsapp", "Integrações", "profile-section-whatsapp"],
    ["/profile/ai-apps", "Integrações", "profile-section-apps-ia"],
  ])("legacy %s opens %s and scrolls to its section", (path, tab, anchor) => {
    open(path);
    expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    const target = document.getElementById(anchor);
    expect(target).not.toBeNull();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(Element.prototype.scrollIntoView.mock.contexts[0]).toBe(target);
  });

  it.each([
    ["/profile/organization", "Organização"],
    ["/profile/integrations", "Integrações"],
    ["/profile/billing", "Plano"],
    ["/profile/categories", "Conta"],
    ["/profile/account", "Conta"],
  ])("%s selects %s without scrolling", (path, tab) => {
    open(path);
    expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("phone: SegmentedControl with the 4 tabs, 44px, and the large title", () => {
    open("/profile/account", { isMobile: true });
    const list = screen.getByRole("tablist");
    const options = within(list).getAllByRole("tab");
    expect(options.map((o) => o.textContent)).toEqual(["Conta", "Organização", "Integrações", "Plano"]);
    expect(list).toHaveStyle({ minHeight: "44px" });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Meu Perfil");
    fireEvent.click(screen.getByRole("tab", { name: "Organização" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/profile/organization" });
  });
});
