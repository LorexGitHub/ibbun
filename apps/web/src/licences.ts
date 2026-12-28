import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizePath, type Plugin } from "vite";

const HEAD = "Open source licences\n\nibbun's web app contains these packages. Each keeps its own licence.\n";
const PACKAGE_DIR = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/;
const LICENCE_FILE = /^(licen[sc]e|copying|notice)/i;

const shippedText = (dir: string) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && LICENCE_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .map((name) => readFileSync(join(dir, name), "utf8").trim())
    .join("\n\n");

const entryOf = (dir: string, texts: string) => {
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const ours = join(texts, `${name}.txt`);
  const text = shippedText(dir) || (existsSync(ours) ? readFileSync(ours, "utf8").trim() : "");
  if (!text) throw new Error(`${name} ${version} ships no licence text. Copy it from the package's repository to ${normalizePath(ours)}`);
  return `\n${"=".repeat(80)}\n${name} ${version}${license ? ` (${license})` : ""}\n\n${text}\n`;
};

export const licences = (texts: string): Plugin => ({
  name: "licences",
  apply: "build",
  generateBundle(_, bundle) {
    const scripts = Object.values(bundle).flatMap((file) => (file.type === "chunk" ? file.moduleIds : []));
    // why: a stylesheet is in no chunk, and Tailwind reports the ones it inlines only as watched files
    const styles = this.getWatchFiles().filter((file) => file.endsWith(".css"));
    const dirs = new Set([...scripts, ...styles].flatMap((file) => PACKAGE_DIR.exec(normalizePath(file).replace(/^\0/, "")) ?? []));
    const entries = new Set([...dirs].map((dir) => entryOf(dir, texts)));
    this.emitFile({ type: "asset", fileName: "licences.txt", source: HEAD + [...entries].sort().join("") });
  },
});
