import { basename, extname } from "node:path/posix";
import ts from "typescript";
import { commentRule, cssComments, isLicence, MAX_COMMENTS, tsComments, type Comment } from "./strict-comments.ts";
import type { Rule, Violation } from "./strict-ratchet.ts";

export { countByFolder, folderOf, improvements, parseBaseline, regressions, RULES, serializeBaseline } from "./strict-ratchet.ts";
export type { Counts, Regression, Rule, Violation } from "./strict-ratchet.ts";

type Found = { pos: number; rule: Rule };

const SCANNED = new Set([".ts", ".tsx", ".mts", ".cts", ".mjs", ".css"]);

export const isScanned = (file: string): boolean => SCANNED.has(extname(file)) && !file.endsWith(".d.ts");

const SCHEMA_CALLS: Record<string, Rule> = {
  passthrough: "schema-passthrough",
  loose: "schema-loose",
  strip: "schema-strip",
  catch: "schema-catch",
};

const NOT_SCHEMAS = new Set(["Promise", "Object", "Array", "JSON", "Math", "Number", "String", "Date", "Buffer", "Response", "Request"]);

const isSchemaRoot = (name: string): boolean => name === "z" || /Schema$/.test(name) || (/^[A-Z][A-Za-z0-9]*$/.test(name) && !NOT_SCHEMAS.has(name));

type Chained = ts.PropertyAccessExpression | ts.ElementAccessExpression | ts.CallExpression | ts.ParenthesizedExpression | ts.NonNullExpression | ts.AwaitExpression;

const isChained = (node: ts.Node): node is Chained =>
  ts.isPropertyAccessExpression(node) ||
  ts.isElementAccessExpression(node) ||
  ts.isCallExpression(node) ||
  ts.isParenthesizedExpression(node) ||
  ts.isNonNullExpression(node) ||
  ts.isAwaitExpression(node);

const rootIdentifier = (node: ts.Node): string | undefined => {
  if (ts.isIdentifier(node)) return node.text;
  return isChained(node) ? rootIdentifier(node.expression) : undefined;
};

const isSchemaChain = (node: ts.Expression): boolean => {
  const root = rootIdentifier(node);
  return root !== undefined && isSchemaRoot(root);
};

type Wrapper = ts.ParenthesizedExpression | ts.AwaitExpression | ts.NonNullExpression | ts.AsExpression | ts.SatisfiesExpression;

const isWrapper = (node: ts.Node): node is Wrapper =>
  ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node);

const unwrap = (node: ts.Expression): ts.Expression => (isWrapper(node) ? unwrap(node.expression) : node);

const BODY_READERS = new Set(["json", "text", "formData", "arrayBuffer", "blob"]);
const ENV_OR_REQUEST = /^(process\.env|c\.req|ctx\.req)\b/;

const isReader = (callee: ts.Expression): boolean => {
  if (!ts.isPropertyAccessExpression(callee)) return false;
  const jsonParse = callee.expression.getText() === "JSON" && callee.name.text === "parse";
  return jsonParse || BODY_READERS.has(callee.name.text);
};

const isExternal = (node: ts.Expression): boolean => {
  const expr = unwrap(node);
  if (ts.isCallExpression(expr)) return isReader(expr.expression) || isExternal(expr.expression);
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) return ENV_OR_REQUEST.test(expr.getText()) || isExternal(expr.expression);
  return false;
};

const enclosingFunction = (node: ts.Node): ts.Node => (ts.isFunctionLike(node.parent) || ts.isSourceFile(node.parent) ? node.parent : enclosingFunction(node.parent));

const containsStatus400 = (node: ts.Node): boolean => (ts.isNumericLiteral(node) && node.text === "400") || ts.forEachChild(node, containsStatus400) === true;

const outerOf = (node: ts.Node): ts.Node => (ts.isParenthesizedExpression(node.parent) ? outerOf(node.parent) : node.parent);

type Method = { target: ts.Expression; name: ts.Identifier | ts.PrivateIdentifier };

const methodCall = (node: ts.Node): Method | undefined =>
  ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) ? { target: node.expression.expression, name: node.expression.name } : undefined;

type Detector = (node: ts.Node, source: ts.SourceFile) => Found[];

const strictObject: Detector = (node, source) => {
  const call = methodCall(node);
  const isZObject = call?.name.text === "object" && ts.isIdentifier(call.target) && call.target.text === "z";
  return isZObject ? [{ pos: call.name.getStart(source), rule: "strict-object" }] : [];
};

const schemaCall: Detector = (node, source) => {
  const call = methodCall(node);
  const rule = call && SCHEMA_CALLS[call.name.text];
  return call && rule && isSchemaChain(call.target) ? [{ pos: call.name.getStart(source), rule }] : [];
};

const parseWithout400: Detector = (node, source) => {
  const call = methodCall(node);
  const unguarded = call?.name.text === "parse" && isSchemaChain(call.target) && rootIdentifier(call.target) !== "JSON" && !containsStatus400(enclosingFunction(node));
  return unguarded ? [{ pos: call.name.getStart(source), rule: "parse-without-400" }] : [];
};

const safeParseData: Detector = (node, source) => {
  if (!ts.isPropertyAccessExpression(node) || node.name.text !== "data") return [];
  const call = methodCall(unwrap(node.expression));
  return call?.name.text === "safeParse" ? [{ pos: node.name.getStart(source), rule: "safe-parse-data" }] : [];
};

const unsafeCast: Detector = (node, source) => {
  if (!ts.isAsExpression(node) && !ts.isNonNullExpression(node)) return [];
  const outer = outerOf(node);
  const nested = ts.isAsExpression(outer) || ts.isNonNullExpression(outer);
  return isExternal(node.expression) && !nested ? [{ pos: node.getStart(source), rule: "unsafe-cast" }] : [];
};

const DETECTORS: Detector[] = [strictObject, schemaCall, parseWithout400, safeParseData, unsafeCast];

const codeViolations = (source: ts.SourceFile): Found[] => {
  const out: Found[] = [];
  const visit = (node: ts.Node) => {
    for (const detect of DETECTORS) out.push(...detect(node, source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
};

const lineOf = (text: string, pos: number): number => text.slice(0, pos).split("\n").length;

const parseKind = (ext: string): ts.ScriptKind => {
  if (ext === ".tsx") return ts.ScriptKind.TSX;
  return ext === ".mjs" ? ts.ScriptKind.JS : ts.ScriptKind.TS;
};

const commentViolations = (comments: Comment[]): Found[] => {
  const found = comments.flatMap((comment) => {
    const rule = commentRule(comment);
    return rule ? [{ pos: comment.pos, rule }] : [];
  });
  const countable = comments.filter((comment) => !isLicence(comment));
  return countable.length > MAX_COMMENTS ? [...found, { pos: countable[MAX_COMMENTS]!.pos, rule: "comment-count" }] : found;
};

const analyse = (file: string, text: string): { code: Found[]; comments: Comment[] } => {
  const ext = extname(file);
  if (ext === ".css") return { code: [], comments: cssComments(text) };
  const source = ts.createSourceFile(basename(file), text, ts.ScriptTarget.Latest, true, parseKind(ext));
  return { code: codeViolations(source), comments: tsComments(source) };
};

export const checkFile = (path: string, text: string): Violation[] => {
  const file = path.replace(/\\/g, "/");
  const { code, comments } = analyse(file, text);
  return [...code, ...commentViolations(comments)].sort((a, b) => a.pos - b.pos).map(({ pos, rule }) => ({ file, line: lineOf(text, pos), rule }));
};
