import { basename, extname } from "node:path/posix";
import ts from "typescript";
import { packageOf } from "./gates.ts";

export const RULES = [
  "strict-object",
  "schema-passthrough",
  "schema-loose",
  "schema-strip",
  "schema-catch",
  "safe-parse-data",
  "parse-without-400",
  "unsafe-cast",
  "comment-not-why",
  "comment-jsdoc",
  "comment-reference",
  "comment-todo",
  "comment-code",
  "comment-count",
] as const;

export type Rule = (typeof RULES)[number];
export type Violation = { file: string; line: number; rule: Rule };
export type Counts = Record<string, Partial<Record<Rule, number>>>;

const MAX_COMMENTS = 5;
const SCANNED = new Set([".ts", ".tsx", ".mts", ".cts", ".mjs", ".css"]);

export const isScanned = (file: string): boolean => SCANNED.has(extname(file)) && !file.endsWith(".d.ts");

export const folderOf = (file: string): string => {
  const path = file.replace(/\\/g, "/");
  const pkg = packageOf(path);
  if (pkg !== ".") return pkg;
  const [first, ...rest] = path.split("/");
  return rest.length ? first! : ".";
};

const SCHEMA_CALLS: Record<string, Rule> = {
  passthrough: "schema-passthrough",
  loose: "schema-loose",
  strip: "schema-strip",
  catch: "schema-catch",
};

const NOT_SCHEMAS = new Set(["Promise", "Object", "Array", "JSON", "Math", "Number", "String", "Date", "Buffer", "Response", "Request"]);

const isSchemaRoot = (name: string) => name === "z" || /Schema$/.test(name) || (/^[A-Z][A-Za-z0-9]*$/.test(name) && !NOT_SCHEMAS.has(name));

const rootIdentifier = (node: ts.Expression): string | undefined => {
  let current: ts.Node = node;
  for (;;) {
    if (ts.isIdentifier(current)) return current.text;
    if (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) current = current.expression;
    else if (ts.isCallExpression(current)) current = current.expression;
    else if (ts.isParenthesizedExpression(current) || ts.isNonNullExpression(current) || ts.isAwaitExpression(current)) current = current.expression;
    else return undefined;
  }
};

const isSchemaChain = (node: ts.Expression): boolean => {
  const root = rootIdentifier(node);
  return root !== undefined && isSchemaRoot(root);
};

const unwrap = (node: ts.Expression): ts.Expression => {
  let current = node;
  while (ts.isParenthesizedExpression(current) || ts.isAwaitExpression(current) || ts.isNonNullExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current))
    current = current.expression;
  return current;
};

const BODY_READERS = new Set(["json", "text", "formData", "arrayBuffer", "blob"]);

const isExternal = (node: ts.Expression): boolean => {
  const expr = unwrap(node);
  if (ts.isCallExpression(expr)) {
    const callee = expr.expression;
    if (ts.isPropertyAccessExpression(callee)) {
      if (callee.expression.getText() === "JSON" && callee.name.text === "parse") return true;
      if (BODY_READERS.has(callee.name.text)) return true;
    }
    return isExternal(callee);
  }
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    const text = expr.getText();
    if (/^process\.env\b/.test(text) || /^(c|ctx)\.req\b/.test(text)) return true;
    return isExternal(expr.expression);
  }
  return false;
};

const enclosingFunction = (node: ts.Node): ts.Node => {
  for (let current = node.parent; current; current = current.parent)
    if (ts.isFunctionLike(current) || ts.isSourceFile(current)) return current;
  return node;
};

const hasStatus400 = (scope: ts.Node): boolean => {
  let found = false;
  const visit = (node: ts.Node) => {
    if (found) return;
    if (ts.isNumericLiteral(node) && node.text === "400") found = true;
    else ts.forEachChild(node, visit);
  };
  visit(scope);
  return found;
};

const codeViolations = (source: ts.SourceFile): Array<{ pos: number; rule: Rule }> => {
  const out: Array<{ pos: number; rule: Rule }> = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const { expression: target, name } = node.expression;
      if (name.text === "object" && ts.isIdentifier(target) && target.text === "z") out.push({ pos: name.getStart(source), rule: "strict-object" });
      const schemaRule = SCHEMA_CALLS[name.text];
      if (schemaRule && isSchemaChain(target)) out.push({ pos: name.getStart(source), rule: schemaRule });
      if (name.text === "parse" && isSchemaChain(target) && rootIdentifier(target) !== "JSON" && !hasStatus400(enclosingFunction(node)))
        out.push({ pos: name.getStart(source), rule: "parse-without-400" });
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === "data") {
      const target = unwrap(node.expression);
      if (ts.isCallExpression(target) && ts.isPropertyAccessExpression(target.expression) && target.expression.name.text === "safeParse")
        out.push({ pos: node.name.getStart(source), rule: "safe-parse-data" });
    }
    if ((ts.isAsExpression(node) || ts.isNonNullExpression(node)) && isExternal(node.expression) && !isInnerOfCast(node))
      out.push({ pos: node.getStart(source), rule: "unsafe-cast" });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
};

const isInnerOfCast = (node: ts.Node): boolean => {
  const parent = node.parent;
  return !!parent && (ts.isAsExpression(parent) || ts.isNonNullExpression(parent) || ts.isParenthesizedExpression(parent)) && isExternal(parent.expression) && (ts.isAsExpression(parent) || ts.isNonNullExpression(parent) || isInnerOfCast(parent));
};

type Comment = { pos: number; text: string; block: boolean; jsdoc: boolean };

const tsComments = (source: ts.SourceFile): Comment[] => {
  const seen = new Map<number, Comment>();
  const collect = (pos: number) => {
    for (const range of [...(ts.getLeadingCommentRanges(source.text, pos) ?? []), ...(ts.getTrailingCommentRanges(source.text, pos) ?? [])]) {
      if (seen.has(range.pos)) continue;
      const raw = source.text.slice(range.pos, range.end);
      const block = range.kind === ts.SyntaxKind.MultiLineCommentTrivia;
      seen.set(range.pos, {
        pos: range.pos,
        block,
        jsdoc: block && raw.startsWith("/**") && raw !== "/**/",
        text: block ? raw.slice(2, -2) : raw.slice(2),
      });
    }
  };
  const visit = (node: ts.Node) => {
    collect(node.getFullStart());
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...seen.values()].sort((a, b) => a.pos - b.pos);
};

const cssComments = (text: string): Comment[] => {
  const out: Comment[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '"' || ch === "'") {
      i++;
      while (i < text.length && text[i] !== ch && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end;
      out.push({ pos: i, block: true, jsdoc: text[i + 2] === "*" && stop > i + 3, text: text.slice(i + 2, stop) });
      i = stop + 2;
    } else i++;
  }
  return out;
};

const REFERENCE = /docs\/|\bADRs?\b|\bissues?\b|#\d+|pull\/|https?:\/\//i;
const TODO = /\b(TODO|FIXME)\b/;
const LICENCE = /\b(licen[sc]e|copyright|SPDX-License-Identifier)\b/i;
const DIRECTIVE = /^\s*(@ts-expect-error|@ts-ignore|@ts-nocheck|eslint-disable(?:-next-line|-line)?|istanbul ignore|v8 ignore|c8 ignore|vitest-environment|biome-ignore|stylelint-disable)\b(.*)$/s;

const isWhy = (c: Comment) => /^\s*why:\s*\S/.test(c.text) && !c.text.trim().includes("\n");

const isDirectiveWithReason = (c: Comment) => {
  const match = DIRECTIVE.exec(c.text);
  if (!match) return false;
  const rest = match[2]!.replace(/^\s*(--)?/, "").trim();
  return rest.length > 0 && (/^eslint|^biome|^stylelint/.test(match[1]!) ? /--/.test(match[2]!) : true);
};

const looksLikeCode = (text: string): boolean => {
  const body = text.trim();
  if (!body || /^why:/i.test(body)) return false;
  if (!/[;{}]$|^(const|let|var|import|export|return|await|function|class)\b|^[\w.$]+\(.*\)$/.test(body)) return false;
  const probe = ts.createSourceFile("probe.ts", body, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  return ((probe as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics ?? []).length === 0;
};

const commentRule = (c: Comment): Rule | undefined => {
  if (c.jsdoc) return "comment-jsdoc";
  if (TODO.test(c.text)) return "comment-todo";
  if (REFERENCE.test(c.text)) return LICENCE.test(c.text) ? undefined : "comment-reference";
  if (LICENCE.test(c.text) || isDirectiveWithReason(c) || isWhy(c)) return undefined;
  if (looksLikeCode(c.text)) return "comment-code";
  return "comment-not-why";
};

const lineOf = (text: string, pos: number): number => {
  let line = 1;
  for (let i = 0; i < pos; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
};

export const checkFile = (path: string, text: string): Violation[] => {
  const file = path.replace(/\\/g, "/");
  const ext = extname(file);
  const out: Array<{ pos: number; rule: Rule }> = [];
  let comments: Comment[];
  if (ext === ".css") comments = cssComments(text);
  else {
    const kind = ext === ".tsx" ? ts.ScriptKind.TSX : ext === ".mjs" ? ts.ScriptKind.JS : ts.ScriptKind.TS;
    const source = ts.createSourceFile(basename(file), text, ts.ScriptTarget.Latest, true, kind);
    out.push(...codeViolations(source));
    comments = tsComments(source);
  }
  for (const comment of comments) {
    const rule = commentRule(comment);
    if (rule) out.push({ pos: comment.pos, rule });
  }
  const countable = comments.filter((c) => !LICENCE.test(c.text));
  if (countable.length > MAX_COMMENTS) out.push({ pos: countable[MAX_COMMENTS]!.pos, rule: "comment-count" });
  return out.sort((a, b) => a.pos - b.pos).map(({ pos, rule }) => ({ file, line: lineOf(text, pos), rule }));
};

export const countByFolder = (violations: Violation[]): Counts => {
  const counts: Counts = {};
  for (const { file, rule } of violations) {
    const folder = (counts[folderOf(file)] ??= {});
    folder[rule] = (folder[rule] ?? 0) + 1;
  }
  return counts;
};

export type Regression = { folder: string; rule: Rule; allowed: number; actual: number };

export const regressions = (actual: Counts, baseline: Counts): Regression[] =>
  Object.entries(actual).flatMap(([folder, rules]) =>
    (Object.entries(rules) as Array<[Rule, number]>)
      .filter(([rule, count]) => count > (baseline[folder]?.[rule] ?? 0))
      .map(([rule, count]) => ({ folder, rule, allowed: baseline[folder]?.[rule] ?? 0, actual: count })),
  );

export const improvements = (actual: Counts, baseline: Counts): Regression[] =>
  Object.entries(baseline).flatMap(([folder, rules]) =>
    (Object.entries(rules) as Array<[Rule, number]>)
      .filter(([rule, allowed]) => (actual[folder]?.[rule] ?? 0) < allowed)
      .map(([rule, allowed]) => ({ folder, rule, allowed, actual: actual[folder]?.[rule] ?? 0 })),
  );

export const serializeBaseline = (counts: Counts): string => {
  const sorted = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((folder) => [folder, Object.fromEntries(Object.entries(counts[folder]!).sort(([a], [b]) => a.localeCompare(b)))]),
  );
  return `${JSON.stringify(sorted, null, 2)}\n`;
};

const BaselineShape = (value: unknown): Counts => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("strict-baseline.json must be an object of folders");
  for (const [folder, rules] of Object.entries(value)) {
    if (typeof rules !== "object" || rules === null) throw new Error(`strict-baseline.json: ${folder} must be an object of rules`);
    for (const [rule, count] of Object.entries(rules))
      if (!(RULES as readonly string[]).includes(rule) || !Number.isInteger(count) || (count as number) < 1)
        throw new Error(`strict-baseline.json: ${folder}.${rule} must be a known rule with a positive integer count`);
  }
  return value as Counts;
};

export const parseBaseline = (json: string): Counts => BaselineShape(JSON.parse(json));
