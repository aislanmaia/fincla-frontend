// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useScopedState } from "../useScopedState.js";

afterEach(cleanup);

const mount = () => renderHook(({ scope }) => useScopedState(scope, "empty"), { initialProps: { scope: "a" } });

describe("useScopedState (R8)", () => {
  it("behaves as useState inside one scope, with a stable setter", () => {
    const { result, rerender } = mount();
    const set = result.current[1];
    act(() => set("one"));
    act(() => set((value) => `${value}+two`));
    rerender({ scope: "a" });
    expect(result.current[0]).toBe("one+two");
    expect(result.current[1]).toBe(set);
  });

  it("starts over in another scope, in the same render", () => {
    const seen = [];
    const { result, rerender } = renderHook(({ scope }) => {
      const state = useScopedState(scope, "empty");
      seen.push([scope, state[0]]);
      return state;
    }, { initialProps: { scope: "a" } });
    act(() => result.current[1]("of a"));
    rerender({ scope: "b" });
    expect(seen.filter(([scope]) => scope === "b").map(([, value]) => value)).not.toContain("of a");
    expect(result.current[0]).toBe("empty");
  });

  it("ignores a late setter of the previous scope, even after coming back to it", () => {
    const { result, rerender } = mount();
    const lateFromA = result.current[1];
    act(() => result.current[1]("of a"));
    rerender({ scope: "b" });
    act(() => lateFromA("late answer"));
    expect(result.current[0]).toBe("empty");
    rerender({ scope: "a" });
    expect(result.current[0]).toBe("empty");
    act(() => lateFromA("late answer"));
    expect(result.current[0]).toBe("empty");
    act(() => result.current[1]("new"));
    expect(result.current[0]).toBe("new");
  });
});
