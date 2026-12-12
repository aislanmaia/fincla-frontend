// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  linkWhatsAppPhone: vi.fn(),
  listWhatsAppConnections: vi.fn(),
  getAssistantInfo: vi.fn(),
}));
vi.mock("../../../../../api/whatsappConnections", () => mocks);

import { INCOMPLETE_NUMBER_TEXT, POLL_MS, WhatsAppStep } from "../WhatsAppStep.jsx";

const NUMBER = "11 98765-4321";
const E164 = "+5511987654321";

const pendingLink = (code = "123456", ttlMs = 10 * 60 * 1000) => ({
  status: "pending",
  connection_id: "c1",
  phone_number: E164,
  verification_code: code,
  expires_at: new Date(Date.now() + ttlMs).toISOString(),
  wa_me_url: `https://wa.me/5585999990000?text=${code}`,
});

async function flush() {
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
}
async function tick(ms) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

function setup(props = {}) {
  const ensureOrganization = vi.fn().mockResolvedValue("org-1");
  const onActiveChange = vi.fn();
  render(<WhatsAppStep ensureOrganization={ensureOrganization} onActiveChange={onActiveChange} {...props} />);
  return { ensureOrganization, onActiveChange };
}

async function requestCode() {
  fireEvent.change(screen.getByLabelText("Número do WhatsApp"), { target: { value: NUMBER } });
  fireEvent.click(screen.getByRole("button", { name: "Gerar código" }));
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.linkWhatsAppPhone.mockReset();
  mocks.listWhatsAppConnections.mockReset().mockResolvedValue({ connections: [] });
  mocks.getAssistantInfo.mockReset().mockResolvedValue({ phone_number: "+55 85 99999-0000", display_name: "Ana", wa_me_url: "https://wa.me/5585999990000" });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("WhatsAppStep (fluxo real)", () => {
  it("blocks an incomplete number and never calls the API", async () => {
    const { ensureOrganization } = setup();
    fireEvent.change(screen.getByLabelText("Número do WhatsApp"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar código" }));
    await flush();
    expect(screen.getByText(INCOMPLETE_NUMBER_TEXT)).toBeTruthy();
    expect(ensureOrganization).not.toHaveBeenCalled();
    expect(mocks.linkWhatsAppPhone).not.toHaveBeenCalled();
  });

  it("creates the organization lazily, links the E.164 number and shows code, copy, open and countdown", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValue(pendingLink());
    const { ensureOrganization } = setup();
    expect(ensureOrganization).not.toHaveBeenCalled(); // nada de org só por abrir o passo
    await requestCode();
    expect(ensureOrganization).toHaveBeenCalledTimes(1);
    expect(mocks.linkWhatsAppPhone).toHaveBeenCalledWith({ organization_id: "org-1", phone_number: E164 });
    expect(screen.getByText("123456")).toBeTruthy();
    expect(screen.getByText(/Envie este código do número que você informou/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copiar" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href")).toBe("https://wa.me/5585999990000?text=123456");
    expect(screen.getByRole("timer").textContent).toBe("Expira em 10:00");
    await tick(2000);
    expect(screen.getByRole("timer").textContent).toBe("Expira em 9:58");
  });

  it("copies the code to the clipboard", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValue(pendingLink());
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    setup();
    await requestCode();
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    await flush();
    expect(writeText).toHaveBeenCalledWith("123456");
    expect(screen.getByRole("button", { name: "Copiado" })).toBeTruthy();
  });

  it("stays pending while the connection is inactive and turns active when it activates", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValue(pendingLink());
    const { onActiveChange } = setup();
    await requestCode();
    mocks.listWhatsAppConnections.mockResolvedValue({ connections: [{ id: "c1", phone_number: E164, is_active: false }] });
    await tick(POLL_MS);
    expect(onActiveChange).not.toHaveBeenCalled();
    expect(screen.getByText("123456")).toBeTruthy();

    mocks.listWhatsAppConnections.mockResolvedValue({ connections: [{ id: "c1", phone_number: E164, is_active: true }] });
    await tick(POLL_MS);
    expect(mocks.listWhatsAppConnections).toHaveBeenCalledWith("org-1");
    expect(screen.getByText("Pronto, o WhatsApp está conectado")).toBeTruthy();
    expect(onActiveChange).toHaveBeenCalledWith(true);
  });

  it("ignores an active connection of a different number", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValue(pendingLink());
    const { onActiveChange } = setup();
    await requestCode();
    mocks.listWhatsAppConnections.mockResolvedValue({ connections: [{ id: "x", phone_number: "+5521987654321", is_active: true }] });
    await tick(POLL_MS);
    expect(onActiveChange).not.toHaveBeenCalled();
  });

  it("expires after 10 minutes and generates a new code", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValueOnce(pendingLink("111111", 5000));
    setup();
    await requestCode();
    await tick(6000);
    expect(screen.getByText("Expirou. Gerar outro código")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir WhatsApp" })).toBeNull();

    mocks.linkWhatsAppPhone.mockResolvedValueOnce(pendingLink("222222"));
    fireEvent.click(screen.getByRole("button", { name: "Gerar novo código" }));
    await flush();
    expect(mocks.linkWhatsAppPhone).toHaveBeenCalledTimes(2);
    expect(mocks.linkWhatsAppPhone).toHaveBeenLastCalledWith({ organization_id: "org-1", phone_number: E164 });
    expect(screen.getByText("222222")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir WhatsApp" })).toBeTruthy();
  });

  it("shows a network-failure message when the polling keeps failing, and recovers", async () => {
    mocks.linkWhatsAppPhone.mockResolvedValue(pendingLink());
    setup();
    await requestCode();
    mocks.listWhatsAppConnections.mockRejectedValue(new Error("network"));
    await tick(POLL_MS * 2);
    expect(screen.getByText(/Não consegui confirmar agora/)).toBeTruthy();
    mocks.listWhatsAppConnections.mockResolvedValue({ connections: [] });
    await tick(POLL_MS);
    expect(screen.queryByText(/Não consegui confirmar agora/)).toBeNull();
  });

  it("shows the error and keeps the form when linking fails", async () => {
    mocks.linkWhatsAppPhone.mockRejectedValue(new Error("boom"));
    setup();
    await requestCode();
    expect(screen.getByRole("alert").textContent.length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Gerar código" })).toBeTruthy();
  });

  it("shows the organization error when it cannot be created", async () => {
    const ensureOrganization = vi.fn().mockRejectedValue(new Error("Sem organização"));
    render(<WhatsAppStep ensureOrganization={ensureOrganization} onActiveChange={() => {}} />);
    await requestCode();
    expect(screen.getByText("Sem organização")).toBeTruthy();
    expect(mocks.linkWhatsAppPhone).not.toHaveBeenCalled();
  });
});
