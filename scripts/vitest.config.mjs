// O vitest do projeto só inclui `src/**`. Este config cobre só os scripts de
// ferramenta: `npx vitest run --config scripts/vitest.config.mjs`.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["scripts/__tests__/**/*.test.mjs"],
  },
});
