import ts from "typescript";
import type { Rule } from "./strict-ratchet.ts";

export const MAX_COMMENTS = 5;

export type Comment = { pos: number; text: string; block: boolean; jsdoc: boolean };

const rangesAt = (text: string, pos: number): ts.CommentRange[] => [
  ...(ts.getLeadingCommentRanges(text, pos) ?? []),
  ...(ts.getTrailingCommentRanges(text, pos) ?? []),
];

const toComment = (text: string, range: ts.CommentRange): Comment => {
  const raw = text.slice(range.pos, range.end);
  const block = range.kind === ts.SyntaxKind.MultiLineCommentTrivia;
  return { pos: range.pos, block, jsdoc: block && raw.startsWith("/**") && raw !== "/**/", text: block ? raw.slice(2, -2) : raw.slice(2) };
};

export const tsComments = (source: ts.SourceFile): Comment[] => {
  const seen = new Map<number, Comment>();
  const visit = (node: ts.Node) => {
    for (const range of rangesAt(source.text, node.getFullStart())) seen.set(range.pos, toComment(source.text, range));
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  return [...seen.values()].sort((a, b) => a.pos - b.pos);
};

const skipString = (text: string, start: number): number => {
  let i = start + 1;
  while (i < text.length && text[i] !== text[start] && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
  return i + 1;
};

const cssComment = (text: string, start: number): Comment & { end: number } => {
  const found = text.indexOf("*/", start + 2);
  const stop = found === -1 ? text.length : found;
  return { pos: start, block: true, jsdoc: text[start + 2] === "*" && stop > start + 3, text: text.slice(start + 2, stop), end: stop + 2 };
};

export const cssComments = (text: string): Comment[] => {
  const out: Comment[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"' || text[i] === "'") i = skipString(text, i);
    else if (text.startsWith("/*", i)) {
      const comment = cssComment(text, i);
      out.push(comment);
      i = comment.end;
    } else i++;
  }
  return out;
};

const REFERENCE = /docs\/|\bADRs?\b|\bissues?\b|#\d+|pull\/|https?:\/\//i;
const TODO = /\b(TODO|FIXME)\b/;
const LICENCE = /\b(licen[sc]e|copyright|SPDX-License-Identifier)\b/i;
const DIRECTIVE =
  /^\s*(@ts-expect-error|@ts-ignore|@ts-nocheck|eslint-disable(?:-next-line|-line)?|istanbul ignore|v8 ignore|c8 ignore|vitest-environment|biome-ignore|stylelint-disable)\b(.*)$/s;
const LINTER_DIRECTIVE = /^(eslint|biome|stylelint)/;
const CODE_SHAPE = /[;{}]$|^(const|let|var|import|export|return|await|function|class)\b|^[\w.$]+\(.*\)$/;

export const isLicence = (comment: Comment): boolean => LICENCE.test(comment.text);

const isWhy = (comment: Comment): boolean => /^\s*why:\s*\S/.test(comment.text) && !comment.text.trim().includes("\n");

const isDirectiveWithReason = (comment: Comment): boolean => {
  const match = DIRECTIVE.exec(comment.text);
  if (!match) return false;
  const [, name, rest] = match;
  const reason = rest!.replace(/^\s*(--)?/, "").trim();
  return reason.length > 0 && (!LINTER_DIRECTIVE.test(name!) || rest!.includes("--"));
};

const parsesCleanly = (code: string): boolean => {
  const probe = ts.createSourceFile("probe.ts", code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  return (probe as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics.length === 0;
};

const looksLikeCode = (text: string): boolean => {
  const body = text.trim();
  return CODE_SHAPE.test(body) && parsesCleanly(body);
};

const BANNED: Array<[(comment: Comment) => boolean, Rule]> = [
  [(c) => c.jsdoc, "comment-jsdoc"],
  [(c) => TODO.test(c.text), "comment-todo"],
  [(c) => REFERENCE.test(c.text) && !isLicence(c), "comment-reference"],
];

const isAllowed = (comment: Comment): boolean => isLicence(comment) || isDirectiveWithReason(comment) || isWhy(comment);

export const commentRule = (comment: Comment): Rule | undefined => {
  const banned = BANNED.find(([matches]) => matches(comment));
  if (banned) return banned[1];
  if (isAllowed(comment)) return undefined;
  return looksLikeCode(comment.text) ? "comment-code" : "comment-not-why";
};
