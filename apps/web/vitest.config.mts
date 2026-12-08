import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `import "server-only"` throws outside a React Server Components build. Unit tests run
      // the server code directly, so they get the package's empty module, as Next's server build does.
      "server-only": fileURLToPath(
        new URL("../../node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    // next-intl imports "next/server" without an extension, which Node's ESM loader can't
    // resolve. Bundling it through Vite resolves the import (needed by src/proxy.test.ts).
    server: { deps: { inline: ["next-intl"] } },
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
