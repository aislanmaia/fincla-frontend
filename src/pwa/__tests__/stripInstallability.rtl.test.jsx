// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";

import { stripInstallability } from "../stripInstallability.js";

afterEach(() => { document.head.innerHTML = ""; });

it("removes the manifest link and standalone metas, keeps the rest", () => {
  document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="description" content="x"><link rel="icon" href="/f.png">';
  stripInstallability();
  expect(document.querySelector('link[rel="manifest"]')).toBeNull();
  expect(document.querySelector('meta[name="apple-mobile-web-app-capable"]')).toBeNull();
  expect(document.querySelector('meta[name="mobile-web-app-capable"]')).toBeNull();
  expect(document.querySelector('meta[name="description"]')).not.toBeNull();
  expect(document.querySelector('link[rel="icon"]')).not.toBeNull();
});
