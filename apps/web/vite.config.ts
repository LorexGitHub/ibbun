import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { licences } from "./src/licences.ts";
import { noServerParts } from "./src/no-server-parts.ts";
import { parseShowcase } from "./src/showcase-flag.ts";

export default defineConfig(({ mode }) => ({
  define: { "import.meta.env.VITE_SHOWCASE": JSON.stringify(parseShowcase(process.env.SHOWCASE ?? loadEnv(mode, "../..", "").SHOWCASE ?? "0") ? "1" : "0"), "process.env.SHOWCASE": JSON.stringify("0"), "process.env.SHOWCASE_STORIES": JSON.stringify("0") },
  plugins: [noServerParts, react(), tailwindcss(), licences(fileURLToPath(new URL("./licences", import.meta.url)))],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "node:crypto": fileURLToPath(new URL("./src/trial/browser-crypto.ts", import.meta.url)),
    },
  },
  server: { port: 5173, proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` } },
}));
