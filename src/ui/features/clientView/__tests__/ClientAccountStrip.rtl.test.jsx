// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { T } from "../../../tokens";
import { ClientAccountStrip } from "../ClientAccountStrip.jsx";
import { ClientViewContext } from "../clientViewContext.js";

afterEach(cleanup);

const view = (over = {}) => ({ isClientView: true, clientName: "Camila Duarte", clientFirstName: "Camila", ...over });
const renderStrip = (props = {}, value = view()) => render(
  <ClientViewContext.Provider value={value}><ClientAccountStrip {...props} /></ClientViewContext.Provider>,
);

describe("ClientAccountStrip", () => {
  it("renders nothing outside a client's panel (not even an empty node)", () => {
    const { container } = render(<ClientAccountStrip kind="entry" />);
    expect(container).toBeEmptyDOMElement();
    const other = renderStrip({}, view({ isClientView: false }));
    expect(other.container).toBeEmptyDOMElement();
  });

  it("entry: `Lançando na conta de {nome}`, the name in bold, with the client's avatar", () => {
    renderStrip({ kind: "entry" });
    const strip = screen.getByTestId("client-account-strip");
    expect(strip).toHaveTextContent("CDLançando na conta de Camila Duarte");
    expect(strip.querySelector("strong")).toHaveTextContent("Camila Duarte");
    expect(strip.querySelector("strong").style.fontWeight).toBe("700");
    const avatar = strip.querySelector("[aria-hidden]");
    expect(avatar).toHaveTextContent("CD");
    expect(avatar.style.width).toBe("20px");
    expect(avatar.style.height).toBe("20px");
  });

  it("change (the default, D5): `Alterando a conta de {nome}`, no avatar", () => {
    renderStrip();
    const strip = screen.getByTestId("client-account-strip");
    expect(strip).toHaveTextContent(/^Alterando a conta de Camila Duarte$/);
    expect(strip.querySelector("[aria-hidden]")).toBeNull();
  });

  it("measures: 13px on the light purple, 36 high (38 on a phone), pinned while the window scrolls", () => {
    const { rerender } = renderStrip();
    const strip = screen.getByTestId("client-account-strip");
    expect(strip.style.height).toBe("36px");
    expect(strip.style.fontSize).toBe("13px");
    expect(strip.style.position).toBe("sticky");
    expect(strip.style.top).toBe("0px");
    expect(strip.style.background).toBe(hex(T.purpleLight));
    expect(strip.style.color).toBe(hex(T.purpleDark));
    expect(strip.style.borderBottom).toContain(hex(T.purpleBorder));
    rerender(<ClientViewContext.Provider value={view()}><ClientAccountStrip isMobile /></ClientViewContext.Provider>);
    expect(screen.getByTestId("client-account-strip").style.height).toBe("38px");
  });

  it("without a name it says `cliente`, like the top band", () => {
    renderStrip({}, view({ clientName: "" }));
    expect(screen.getByTestId("client-account-strip")).toHaveTextContent(/^Alterando a conta de cliente$/);
    cleanup();
    renderStrip({ kind: "entry" }, view({ clientName: "   " }));
    expect(screen.getByTestId("client-account-strip")).toHaveTextContent("CLançando na conta de cliente");
  });

  it("without the flag the height follows the screen: 38 under 768px, 36 from there", () => {
    const at = (width) => { Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width }); };
    at(390);
    renderStrip();
    expect(screen.getByTestId("client-account-strip").style.height).toBe("38px");
    cleanup();
    at(1280);
    renderStrip();
    expect(screen.getByTestId("client-account-strip").style.height).toBe("36px");
  });

  it("a long name is cut with an ellipsis instead of widening the window", () => {
    renderStrip({}, view({ clientName: "Maria Fernanda de Albuquerque Montenegro e Silva Sobrinha dos Santos" }));
    const text = screen.getByTestId("client-account-strip").lastChild;
    expect(text.style.textOverflow).toBe("ellipsis");
    expect(text.style.overflow).toBe("hidden");
    expect(text.style.whiteSpace).toBe("nowrap");
  });
});

/** jsdom reports colours as `rgb(...)`. */
function hex(value) {
  const probe = document.createElement("div");
  probe.style.color = value;
  return probe.style.color;
}
