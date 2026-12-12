import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { noServerParts } from "./src/no-server-parts.ts";
import { parseShowcase } from "./src/showcase-flag.ts";

export default defineConfig(({ mode }) => ({
  define: { "import.meta.env.VITE_SHOWCASE": JSON.stringify(parseShowcase(process.env.SHOWCASE ?? loadEnv(mode, "../..", "").SHOWCASE ?? "0") ? "1" : "0") },
  plugins: [noServerParts, react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // why: register.ts imports each server part lazily; the browser never loads it but the dep scanner follows it into native packages
  optimizeDeps: { exclude: ["@node-rs/argon2"] },
  server: { port: 5173, proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` } },
}));
