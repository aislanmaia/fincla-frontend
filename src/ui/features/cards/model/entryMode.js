import { shouldUseRealData } from "../../../dataMode.js";

/**
 * N44: `real` (organização escolhida e dado de verdade) · `demo` (modo `mock` sem organização: telas novas com respostas
 * de exemplo) · `empty` (`empty`, ou sem organização fora do `mock`).
 */
export function entryMode({ dataMode = "live", organizationId = null } = {}) {
  if (shouldUseRealData(organizationId, dataMode)) return "real";
  return dataMode === "mock" ? "demo" : "empty";
}
