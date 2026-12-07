import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      provider: "v8",
      include: [
        "src/shared/api/{api-client,envelope,http}.ts",
        "src/shared/hooks/*.ts",
        "src/features/auth/{session-store,validation}.ts",
      ],
      reporter: ["text", "html", "json-summary"],
      thresholds: { lines: 50, functions: 50, statements: 50, branches: 50 },
    },
  },
});
