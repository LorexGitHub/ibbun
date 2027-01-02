import { globSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const NAMES = ["JMdict", "KANJIDIC2", "KRADFILE", "Electronic Dictionary Research and Development Group", "EN", "Ctrl K"];
const SPOKEN = /^(aria-label|alt|title|placeholder|description|heading|label|note|fact|submit)$/;
const WORDS = /[A-Za-z]{2}/;

const TRANSLATES = /^(t|rich|message)$/;

const written = (node: ts.Node | undefined): string[] => {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map(({ literal }) => literal.text)];
  if (ts.isConditionalExpression(node)) return [...written(node.whenTrue), ...written(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return written(node.right);
  return [];
};

export const untranslated = (path: string, source: string): string[] => {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const say = (text: string) => {
    const said = text.replace(/\s+/g, " ").trim();
    if (WORDS.test(said) && !NAMES.includes(said)) found.push(said);
  };
  const sayAll = (node: ts.Node | undefined) => written(node).forEach(say);
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && TRANSLATES.test(node.expression.getText())) return;
    if (ts.isPropertyAssignment(node) && ts.findAncestor(node, ts.isFunctionLike) && SPOKEN.test(node.name.getText())) sayAll(node.initializer);
    if (ts.isJsxAttribute(node) && SPOKEN.test(node.name.getText())) sayAll(node.initializer);
    if (ts.isJsxExpression(node) && (!ts.isJsxAttribute(node.parent) || SPOKEN.test(node.parent.name.getText()))) sayAll(node.expression);
    if (ts.isJsxText(node)) say(node.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

const screens = globSync(["apps/web/src/**/*.tsx", "platform/ui/src/**/*.tsx", "slices/**/*.tsx"], { exclude: (name) => /node_modules|vendor|\.test\.tsx$|(^|\/)testing\.tsx$/.test(name.toString()) });

describe("the Japanese version", () => {
  it("sees text and labels written straight into a screen", () => {
    expect(untranslated("a.tsx", '<p aria-label="Main">Log in {t("Done")}</p>')).toEqual(["Main", "Log in"]);
  });

  it("sees text chosen or put together in code", () => {
    expect(untranslated("a.tsx", 'const A = () => <p title={on ? "Shown" : t("Done")} className="big one">{`${n} cards`}{[{ label: "All" }]}{t("Next")}</p>')).toEqual(["Shown", "cards", "All"]);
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
