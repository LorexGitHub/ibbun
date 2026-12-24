// PROTOTYPE, throwaway. Starts the API (:3100) and web app (:5273) on the scratch database ibbun_prototype_wipe_me.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const envFile = [`${root}.env`, `${root}../../../.env`].find((f) => existsSync(f));
const url = new URL(readFileSync(envFile, "utf8").match(/^DATABASE_URL=(.*)$/m)[1].trim());
url.pathname = "/ibbun_prototype_wipe_me";
const env = { ...process.env, DATABASE_URL: url.href, AUTH_SECRET: "dev-only-secret-not-for-production-use", APP_URL: "http://localhost:5273", API_PORT: "3100" };
spawn(process.execPath, ["src/main.ts"], { cwd: `${root}apps/api`, env, stdio: "inherit" });
spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", "5273", "--strictPort"], { cwd: `${root}apps/web`, env, stdio: "inherit" });
console.log("Open http://localhost:5273/?variant=A");
