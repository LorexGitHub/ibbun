import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import { functionBuild, workerBuild } from "./bundle.mjs";
import { parseBuildTarget } from "./input.ts";

const settings = { api: functionBuild, worker: workerBuild };
const name = parseBuildTarget(process.argv.slice(2), ["api", "worker"]);
const { install, external, resolve: { alias }, moduleTypes } = settings[name];

const app = resolve(import.meta.dirname, "../../apps", name);
const out = resolve(app, "dist/lambda");
rmSync(out, { recursive: true, force: true });

// why: esbuild's own `alias` takes package names only, and a slice imports its web part by a relative path.
const relativeAliases = {
  name: "relative-aliases",
  setup(b) {
    for (const [from, to] of Object.entries(alias)) {
      const filter = new RegExp(`^${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
      b.onResolve({ filter }, () => ({ path: to }));
    }
  },
};

// why: @ibbun/db reads ../certs from its own module, and Lambda's handler is app/index.handler, so certs/ sits beside app/.
mkdirSync(resolve(out, "certs"), { recursive: true });
copyFileSync(resolve(import.meta.dirname, "../../platform/db/certs/rds-global-bundle.pem"), resolve(out, "certs/rds-global-bundle.pem"));

await build({
  entryPoints: [resolve(app, "src/lambda.ts")],
  outfile: resolve(out, "app/index.mjs"),
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  // why: CommonJS dependencies inside an ES module bundle still call require.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  external: [...external, ...install],
  loader: moduleTypes,
  plugins: [relativeAliases],
  minify: true,
  sourcemap: "linked",
  logLevel: "warning",
});

// why: pnpm links every installed package under node_modules/.pnpm/node_modules, whichever workspace package depends on it.
const requireFromStore = createRequire(resolve(import.meta.dirname, "../../node_modules/.pnpm/node_modules/"));
const version = (pkg) => JSON.parse(readFileSync(requireFromStore.resolve(`${pkg}/package.json`), "utf8")).version;
const dependencies = Object.fromEntries(install.map((pkg) => [pkg, version(pkg)]));
writeFileSync(resolve(out, "package.json"), JSON.stringify({ type: "module", dependencies }, null, 2));

const npm = spawnSync("npm", ["install", "--omit=dev", "--no-package-lock", "--os=linux", "--cpu=arm64", "--libc=glibc"], {
  cwd: out,
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exitCode = npm.status ?? 1;
