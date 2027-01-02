import { globSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const NAMES = ["JMdict", "KANJIDIC2", "KRADFILE", "Electronic Dictionary Research and Development Group", "EN"];
const SPOKEN = /^(aria-label|alt|title|placeholder|description|heading|label|note|fact|submit)$/;
const WORDS = /[A-Za-z]{2}/;

export const untranslated = (path: string, source: string): string[] => {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const say = (text: string) => {
    const said = text.replace(/\s+/g, " ").trim();
    if (WORDS.test(said) && !NAMES.includes(said)) found.push(said);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) say(node.text);
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer) && SPOKEN.test(node.name.getText())) say(node.initializer.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

const screens = globSync(["apps/web/src/**/*.tsx", "platform/ui/src/**/*.tsx", "slices/**/*.tsx"], { exclude: (name) => /node_modules|vendor|\.test\.tsx$/.test(name.toString()) });

describe("the Japanese version", () => {
  it("sees text and labels written straight into a screen", () => {
    expect(untranslated("a.tsx", '<p aria-label="Main">Log in {t("Done")}</p>')).toEqual(["Main", "Log in"]);
  });

  it("finds the screens", () => expect(screens.length).toBeGreaterThan(50));

  it.each(screens)("%s takes every word from its words.ts", (path) => {
    expect(untranslated(path, readFileSync(path, "utf8"))).toEqual([]);
  });

  it.each(globSync("slices/*/register.ts"))("%s names its screen in Japanese", (path) => {
    const source = readFileSync(path, "utf8");
    if (source.includes("nav:")) expect(source).toMatch(/ja: \{ label: "[^"]+", blurb: "[^"]+" \}/);
  });
});
