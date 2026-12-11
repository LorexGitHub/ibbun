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
export type Regression = { folder: string; rule: Rule; allowed: number; actual: number };

export const folderOf = (file: string): string => {
  const path = file.replace(/\\/g, "/");
  const pkg = packageOf(path);
  const [first, ...rest] = path.split("/");
  if (pkg !== ".") return pkg;
  return rest.length ? first! : ".";
};

export const countByFolder = (violations: Violation[]): Counts => {
  const counts: Counts = {};
  for (const { file, rule } of violations) {
    const folder = (counts[folderOf(file)] ??= {});
    folder[rule] = (folder[rule] || 0) + 1;
  }
  return counts;
};

type Row = { folder: string; rule: Rule; count: number };

const rowsOf = (counts: Counts): Row[] =>
  Object.entries(counts).flatMap(([folder, rules]) => Object.entries(rules).map(([rule, count]) => ({ folder, rule: rule as Rule, count })));

const countOf = (counts: Counts, folder: string, rule: Rule): number => counts[folder]?.[rule] || 0;

export const regressions = (actual: Counts, baseline: Counts): Regression[] =>
  rowsOf(actual)
    .filter((row) => row.count > countOf(baseline, row.folder, row.rule))
    .map((row) => ({ folder: row.folder, rule: row.rule, allowed: countOf(baseline, row.folder, row.rule), actual: row.count }));

export const improvements = (actual: Counts, baseline: Counts): Regression[] =>
  rowsOf(baseline)
    .filter((row) => countOf(actual, row.folder, row.rule) < row.count)
    .map((row) => ({ folder: row.folder, rule: row.rule, allowed: row.count, actual: countOf(actual, row.folder, row.rule) }));

const sortedEntries = <T>(record: Record<string, T>): Array<[string, T]> => Object.entries(record).sort(([a], [b]) => a.localeCompare(b));

export const serializeBaseline = (counts: Counts): string => {
  const sorted = Object.fromEntries(sortedEntries(counts).map(([folder, rules]) => [folder, Object.fromEntries(sortedEntries(rules))]));
  return `${JSON.stringify(sorted, null, 2)}\n`;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const isKnownRule = (rule: string): rule is Rule => (RULES as readonly string[]).includes(rule);

const isPositiveInteger = (value: unknown): boolean => Number.isInteger(value) && (value as number) > 0;

const checkEntry = (folder: string, rule: string, count: unknown) => {
  if (!isKnownRule(rule) || !isPositiveInteger(count))
    throw new Error(`strict-baseline.json: ${folder}.${rule} must be a known rule with a positive integer count`);
};

const checkFolder = (folder: string, rules: unknown) => {
  if (!isRecord(rules)) throw new Error(`strict-baseline.json: ${folder} must be an object of rules`);
  for (const [rule, count] of Object.entries(rules)) checkEntry(folder, rule, count);
};

export const parseBaseline = (json: string): Counts => {
  const value: unknown = JSON.parse(json);
  if (!isRecord(value)) throw new Error("strict-baseline.json must be an object of folders");
  for (const [folder, rules] of Object.entries(value)) checkFolder(folder, rules);
  return value as Counts;
};
