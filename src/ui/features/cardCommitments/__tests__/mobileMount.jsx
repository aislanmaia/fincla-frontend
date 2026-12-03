import { render } from "@testing-library/react";
import { vi } from "vitest";

import { MobileChromeContext } from "../../../layouts/mobileChrome.js";
import { installHttp } from "../../cards/model/hooks/__tests__/httpDouble.js";
import { CardDetailFrame } from "../../cardDetail/CardDetailPage.jsx";
import { ORG, PUB } from "./commitmentsFixture.js";

/** Mounts the Commitments tab at 390 (isMobile) with the HTTP double; `ctx.setMenu` receives the items of the top "⋯". */
export function mountMobile({ routes, props = {} }) {
  const http = installHttp(routes);
  const navigate = vi.fn();
  const ctx = { setTop: vi.fn(), setMenu: vi.fn(), setSelection: vi.fn(), setScroller: vi.fn() };
  const view = render(
    <MobileChromeContext.Provider value={ctx}>
      <CardDetailFrame cardPublicId={PUB} tab="commitments" navigate={navigate} isMobile organizationId={ORG} onReconcileInvoice={vi.fn()} onNewItem={vi.fn()} onNewCardRefund={vi.fn()} {...props} />
    </MobileChromeContext.Provider>,
  );
  const menuItems = () => ctx.setMenu.mock.calls.map((c) => c[0]).filter((a) => a?.length).pop() ?? [];
  return { http, navigate, ctx, menuItems, ...view };
}

export const text = (el) => el.textContent.replace(/ /g, " ");
export const centsOf = (s) => Math.round(Number(s.replace(/[^\d,]/g, "").replace(",", ".")) * 100);
