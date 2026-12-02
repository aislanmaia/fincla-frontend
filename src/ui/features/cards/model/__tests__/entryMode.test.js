import { describe, it, expect } from "vitest";
import { entryMode } from "../entryMode.js";

describe("N44 modo demonstração", () => {
  it("mock without organization is the demo", () => {
    expect(entryMode({ dataMode: "mock", organizationId: null })).toBe("demo");
    expect(entryMode({ dataMode: "mock", organizationId: undefined })).toBe("demo");
  });
  it("empty or live without organization is empty", () => {
    expect(entryMode({ dataMode: "empty", organizationId: null })).toBe("empty");
    expect(entryMode({ dataMode: "live", organizationId: null })).toBe("empty");
    expect(entryMode({ organizationId: null })).toBe("empty");
  });
  it("with an organization the real data, except 'empty'", () => {
    expect(entryMode({ dataMode: "live", organizationId: "org-1" })).toBe("real");
    expect(entryMode({ organizationId: "org-1" })).toBe("real");
    expect(entryMode({ dataMode: "mock", organizationId: "org-1" })).toBe("real");
    expect(entryMode({ dataMode: "empty", organizationId: "org-1" })).toBe("empty");
  });
});
