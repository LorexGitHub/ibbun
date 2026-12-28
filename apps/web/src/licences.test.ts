import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { licences } from "./licences.ts";

let root: string;
const put = (files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
};
const pkg = (name: string, more: Record<string, string> = {}, licence: string | null = "MIT") => {
  const dir = `node_modules/${name}`;
  put({ [`${dir}/package.json`]: JSON.stringify({ name, version: "1.2.3", license: licence ?? undefined, main: "index.js" }), [`${dir}/index.js`]: `export default "${name}";` });
  put(Object.fromEntries(Object.entries(more).map(([file, text]) => [`${dir}/${file}`, text])));
};
const built = async () => {
  const result = await build({ root, configFile: false, logLevel: "silent", build: { write: false }, plugins: [licences(join(root, "texts"))] });
  if (!("output" in result)) throw new Error("expected one build");
  const file = result.output.find((o) => o.fileName === "licences.txt");
  return file?.type === "asset" ? String(file.source) : undefined;
};
const page = (script: string) => put({ "index.html": '<script type="module" src="/main.js"></script>', "main.js": script });

beforeEach(() => void (root = mkdtempSync(join(tmpdir(), "licences-"))));
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the licence file of a web build", () => {
  it("holds the name, version, licence and text of each bundled package once, in order of name", async () => {
    pkg("zebra", { LICENSE: "Copyright Zebra\n", "more/deep.js": "export default 1;" });
    pkg("@scope/ant", { "licence.md": "Copyright Ant" }, "ISC");
    page('import z from "zebra"; import d from "zebra/more/deep.js"; import a from "@scope/ant"; console.log(z, d, a);');
    expect(await built()).toBe(
      "Open source licences\n\nibbun's web app contains these packages. Each keeps its own licence.\n" +
        `\n${"=".repeat(80)}\n@scope/ant 1.2.3 (ISC)\n\nCopyright Ant\n` +
        `\n${"=".repeat(80)}\nzebra 1.2.3 (MIT)\n\nCopyright Zebra\n`,
    );
  });

  it("lists a package that ships only CSS", async () => {
    pkg("paint", { LICENSE: "Copyright Paint", "paint.css": "a { color: red; }" });
    page('import "paint/paint.css";');
    expect(await built()).toContain("paint 1.2.3 (MIT)\n\nCopyright Paint");
  });

  it("keeps a notice file next to the licence, and takes no folder or other file for one", async () => {
    pkg("apache", { LICENSE: "The terms", NOTICE: "The notice", "licenses/other.txt": "Not this", "my-license.js": "Nor this" });
    page('import a from "apache"; console.log(a);');
    const text = await built();
    expect(text).toContain("The terms\n\nThe notice\n");
    expect(text).not.toMatch(/Not this|Nor this/);
  });

  it("names a package that declares no licence by its text alone", async () => {
    pkg("quiet", { COPYING: "Copyright Quiet" }, null);
    page('import q from "quiet"; console.log(q);');
    expect(await built()).toContain("quiet 1.2.3\n\nCopyright Quiet\n");
  });

  it("leaves out a package the build does not use", async () => {
    pkg("used", { LICENSE: "Copyright Used" });
    pkg("unused", { LICENSE: "Copyright Unused" });
    page('import u from "used"; console.log(u);');
    expect(await built()).not.toContain("unused");
  });

  it("takes the text from our own folder when a package ships none", async () => {
    pkg("@scope/bare");
    put({ "texts/@scope/bare.txt": "Copyright Bare" });
    page('import b from "@scope/bare"; console.log(b);');
    expect(await built()).toContain("@scope/bare 1.2.3 (MIT)\n\nCopyright Bare\n");
  });

  it("fails the build when there is no text at all, and says which file to add", async () => {
    pkg("bare");
    page('import b from "bare"; console.log(b);');
    await expect(built()).rejects.toThrow(/bare 1\.2\.3 ships no licence text.*texts\/bare\.txt/);
  });
});
