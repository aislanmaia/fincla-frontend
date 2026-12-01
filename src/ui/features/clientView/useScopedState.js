import { useCallback, useState } from "react";

/**
 * `useState` that belongs to one account on screen (`scope`). When the scope changes the value goes back to
 * `initial` in the same render, and a setter captured before the change (a delayed response) is ignored —
 * even if the same scope comes back later (spec R8).
 */
export function useScopedState(scope, initial) {
  const [first] = useState(() => initial);
  const [entry, setEntry] = useState(() => ({ scope, generation: 0, value: first }));
  let current = entry;
  if (entry.scope !== scope) {
    current = { scope, generation: entry.generation + 1, value: first };
    setEntry(current);
  }
  const { generation } = current;
  const setValue = useCallback(
    (next) => {
      setEntry((state) => {
        if (state.generation !== generation) return state;
        const value = typeof next === "function" ? next(state.value) : next;
        return Object.is(value, state.value) ? state : { ...state, value };
      });
    },
    [generation],
  );
  return [current.value, setValue];
}
