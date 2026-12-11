import ts from "typescript";
import type { Rule } from "./strict-ratchet.ts";

export const MAX_COMMENTS = 5;

export type Comment = { pos: number; text: string; block: boolean; jsdoc: boolean };

const rangesAt = (text: string, pos: number): ts.CommentRange[] =>
  [ts.getLeadingCommentRanges(text, pos), ts.getTrailingCommentRanges(text, pos)].flatMap((ranges) => ranges || []);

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

const CSS_TOKEN = /"(?:[^"\\n]|\.)*"?|'(?:[^'\\n]|\.)*'?|\/\*(?<body>[\s\S]*?)(?:\*\/|$)|[\s\S]/g;

export const cssComments = (text: string): Comment[] =>
  [...text.matchAll(CSS_TOKEN)].flatMap((match) => {
    const body = match.groups!.body;
    return body === undefined ? [] : [{ pos: match.index, block: true, jsdoc: body.startsWith("*"), text: body }];
  });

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
  return reason !== "" && (!LINTER_DIRECTIVE.test(name!) || rest!.includes("--"));
};

const parsesCleanly = (code: string): boolean => {
  const probe = ts.createSourceFile("probe.ts", code, ts.ScriptTarget.Latest);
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
