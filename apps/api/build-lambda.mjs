import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
// why: ships a platform-specific .node binding, so it is installed on Lambda, not bundled.
const native = ["@node-rs/argon2"];
const require = createRequire(here("../../core/learner/package.json"));
const version = (name) => JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")).version;

// why: the API never loads a slice web part, which register.ts imports lazily.
const noWebParts = {
  name: "no-web-parts",
  setup(b) {
    b.onResolve({ filter: /^\.\/web\/index\.tsx?$/ }, ({ path }) => ({ path, namespace: "no-web-part" }));
    b.onLoad({ filter: /.*/, namespace: "no-web-part" }, () => ({ contents: "export {};" }));
  },
};

await build({
  entryPoints: [here("src/lambda.ts")],
  outfile: here("dist/lambda/index.mjs"),
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  minify: true,
  sourcemap: "linked",
  external: [...native, "pg-native"],
  // why: bundled CommonJS still calls require.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  plugins: [noWebParts],
  logLevel: "info",
});

const dependencies = Object.fromEntries(native.map((name) => [name, version(name)]));
writeFileSync(here("dist/lambda/package.json"), `${JSON.stringify({ type: "module", private: true, dependencies }, null, 2)}\n`);
