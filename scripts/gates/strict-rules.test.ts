import { describe, expect, it } from "vitest";
import { checkFile, countByFolder, folderOf, improvements, isScanned, parseBaseline, regressions, serializeBaseline, type Rule } from "./strict-rules.ts";

const rulesOf = (code: string, path = "slices/x/src/a.ts") => checkFile(path, code).map((v) => v.rule);

const manyComments = (n: number) => Array.from({ length: n }, (_, i) => `// why: reason ${i}\nconst a${i} = ${i};`).join("\n");

const FIXTURES: Array<{ rule: Rule; bad: string; fixed: string; path?: string }> = [
  { rule: "strict-object", bad: "const A = z.object({ a: z.string() });", fixed: "const A = z.strictObject({ a: z.string() });" },
  { rule: "schema-passthrough", bad: "const A = z.strictObject({}).passthrough();", fixed: "const A = z.strictObject({});" },
  { rule: "schema-loose", bad: "const A = z.strictObject({}).loose();", fixed: "const A = z.strictObject({});" },
  { rule: "schema-strip", bad: "const A = z.strictObject({}).strip();", fixed: "const A = z.strictObject({});" },
  { rule: "schema-catch", bad: "const A = z.string().catch('x');", fixed: "const A = z.string();" },
  {
    rule: "safe-parse-data",
    bad: "const v = Query.safeParse(x).data;",
    fixed: "const r = Query.safeParse(x);\nif (!r.success) throw new Error('bad');\nconst v = r.data;",
  },
  {
    rule: "parse-without-400",
    bad: "export const read = (x: unknown) => Query.parse(x);",
    fixed: "export const read = (c: Ctx, x: unknown) => { try { return Query.parse(x); } catch { return c.json({ message: 'bad' }, 400); } };",
  },
  { rule: "unsafe-cast", bad: "const id = c.req.param('id') as Id;", fixed: "const id = Id.safeParse(c.req.param('id'));" },
  { rule: "unsafe-cast", bad: "const a = JSON.parse(text) as Row;", fixed: "const a = Row.safeParse(JSON.parse(text));" },
  { rule: "unsafe-cast", bad: "const a = process.env.KEY!;", fixed: "const a = Env.safeParse(process.env);" },
  { rule: "unsafe-cast", bad: "const a = (await res.json()) as unknown as Row;", fixed: "const a = Row.safeParse(await res.json());" },
  { rule: "comment-not-why", bad: "// the answer\nconst a = 1;", fixed: "// why: the unit is milliseconds\nconst a = 1;" },
  { rule: "comment-jsdoc", bad: "/** Adds one. */\nexport const inc = (n: number) => n + 1;", fixed: "export const inc = (n: number) => n + 1;" },
  { rule: "comment-reference", bad: "// why: see docs/architecture.md\nconst a = 1;", fixed: "// why: slices never import each other\nconst a = 1;" },
  { rule: "comment-reference", bad: "// why: fixes #123\nconst a = 1;", fixed: "// why: the API rounds down\nconst a = 1;" },
  { rule: "comment-todo", bad: "// TODO: later\nconst a = 1;", fixed: "const a = 1;" },
  { rule: "comment-todo", bad: "// FIXME\nconst a = 1;", fixed: "const a = 1;" },
  { rule: "comment-code", bad: "// const a = 1;\nconst b = 2;", fixed: "const b = 2;" },
  { rule: "comment-count", bad: manyComments(6), fixed: manyComments(5) },
  { rule: "comment-not-why", bad: ".a { color: red; } /* the box */", fixed: ".a { color: red; } /* why: matches the print palette */", path: "apps/web/a.css" },
  { rule: "comment-not-why", bad: "// the answer\nexport const a = 1;", fixed: "export const a = 1;", path: "scripts/a.mjs" },
  { rule: "comment-not-why", bad: "export const A = () => <p>{/* the answer */}</p>;", fixed: "export const A = () => <p />;", path: "apps/web/A.tsx" },
];

describe("each rule", () => {
  for (const { rule, bad, fixed, path } of FIXTURES) {
    it(`${rule}: fails the bad fixture and passes the fixed one (${bad.split("\n")[0]!.slice(0, 40)})`, () => {
      expect(rulesOf(bad, path)).toContain(rule);
      expect(rulesOf(fixed, path)).toEqual([]);
    });
  }
});

describe("what the code checks do not misread", () => {
  it("ignores rule words inside strings, templates and regular expressions", () => {
    const code = "const a = 'z.object(x) // TODO';\nconst b = `JSON.parse(x) as Row // not a comment`;\nconst c = /\\/\\/ TODO/;";
    expect(rulesOf(code)).toEqual([]);
  });

  it("allows a promise catch, a plain JSON.parse and a cast of local data", () => {
    expect(rulesOf("fetch(u).catch(() => undefined);\nPromise.resolve().catch(() => undefined);\nconst a = JSON.parse(t);\nconst b = local as Row;")).toEqual([]);
  });

  it("reports one cast for as unknown as", () => {
    expect(rulesOf("const a = c.req.query() as unknown as Row;")).toEqual(["unsafe-cast"]);
  });

  it("allows licence headers and directives that carry a reason", () => {
    expect(rulesOf("// Copyright 2026 ibbun\n// @ts-expect-error the library types omit this\nconst a: number = 'x';")).toEqual([]);
    expect(rulesOf("// @vitest-environment happy-dom the screens render into a DOM\nconst a = 1;")).toEqual([]);
  });

  it("rejects a directive without a reason", () => {
    expect(rulesOf("// @ts-expect-error\nconst a: number = 'x';")).toEqual(["comment-not-why"]);
  });

  it("reports the line of each violation", () => {
    expect(checkFile("a.ts", "const a = 1;\n\nconst B = z.object({});")).toEqual([{ file: "a.ts", line: 3, rule: "strict-object" }]);
  });

  it("reads Windows paths the same as Linux paths", () => {
    expect(checkFile("slices\\x\\src\\a.ts", "const B = z.object({});")[0]!.file).toBe("slices/x/src/a.ts");
    expect(folderOf("slices\\x\\src\\a.ts")).toBe("slices/x");
  });
});

describe("which files are scanned and which folder they count under", () => {
  it("scans TypeScript, TSX, MJS and CSS, but not declaration files or markdown", () => {
    expect(["a.ts", "a.tsx", "a.mjs", "a.css"].every(isScanned)).toBe(true);
    expect(["a.d.ts", "a.md", "a.json"].some(isScanned)).toBe(false);
  });

  it("names the workspace package, the top folder, or the root", () => {
    expect(folderOf("core/progress/src/a.ts")).toBe("core/progress");
    expect(folderOf("scripts/gates/a.ts")).toBe("scripts");
    expect(folderOf("playwright.config.ts")).toBe(".");
  });
});

describe("the ratchet", () => {
  const actual = countByFolder([
    { file: "slices/a/x.ts", line: 1, rule: "strict-object" },
    { file: "slices/a/y.ts", line: 2, rule: "strict-object" },
    { file: "slices/b/x.ts", line: 1, rule: "comment-todo" },
  ]);

  it("counts violations per folder and rule", () => {
    expect(actual).toEqual({ "slices/a": { "strict-object": 2 }, "slices/b": { "comment-todo": 1 } });
  });

  it("passes at the baseline and fails above it", () => {
    expect(regressions(actual, actual)).toEqual([]);
    expect(regressions(actual, { "slices/a": { "strict-object": 1 }, "slices/b": { "comment-todo": 1 } })).toEqual([
      { folder: "slices/a", rule: "strict-object", allowed: 1, actual: 2 },
    ]);
  });

  it("gives a folder missing from the baseline zero tolerance", () => {
    expect(regressions(actual, { "slices/a": { "strict-object": 2 } })).toEqual([{ folder: "slices/b", rule: "comment-todo", allowed: 0, actual: 1 }]);
    expect(regressions(actual, {})).toHaveLength(2);
  });

  it("fails again when a dirty folder's entry is removed", () => {
    const without = { "slices/a": actual["slices/a"]! };
    expect(regressions(actual, without).map((r) => r.folder)).toEqual(["slices/b"]);
  });

  it("lists counts that went down so the baseline can shrink", () => {
    expect(improvements(actual, { "slices/a": { "strict-object": 5 }, "slices/b": { "comment-todo": 1 } })).toEqual([
      { folder: "slices/a", rule: "strict-object", allowed: 5, actual: 2 },
    ]);
  });

  it("writes the baseline sorted with a final newline and reads it back", () => {
    const text = serializeBaseline({ "slices/b": { "comment-todo": 1 }, "slices/a": { "strict-object": 2 } });
    expect(text).toBe('{\n  "slices/a": {\n    "strict-object": 2\n  },\n  "slices/b": {\n    "comment-todo": 1\n  }\n}\n');
    expect(parseBaseline(text)).toEqual({ "slices/a": { "strict-object": 2 }, "slices/b": { "comment-todo": 1 } });
  });

  it("rejects a baseline with an unknown rule or a bad count", () => {
    expect(() => parseBaseline('{"a":{"nope":1}}')).toThrow();
    expect(() => parseBaseline('{"a":{"strict-object":0}}')).toThrow();
    expect(() => parseBaseline("[]")).toThrow();
  });
});

describe("comments on the same line as code", () => {
  it("counts a trailing comment", () => {
    expect(rulesOf("const a = 1; // the answer")).toEqual(["comment-not-why"]);
  });
});

describe("css strings and chains", () => {
  const css = (code: string) => rulesOf(code, "apps/web/a.css");

  it("does not read a comment marker inside a string", () => {
    expect(css(".a::before { content: '/* x */'; }\n.b::after { content: \"/* y */\"; }")).toEqual([]);
  });

  it("skips an escaped quote and stops a string at the end of the line", () => {
    expect(css(".a::before { content: 'it\\'s /* x */'; }")).toEqual([]);
    expect(css(".a { content: 'open\n} /* the box */")).toEqual(["comment-not-why"]);
  });

  it("reads an unterminated comment to the end", () => {
    expect(css(".a {} /* the box")).toEqual(["comment-not-why"]);
  });

  it("flags a cast through an element access, a call, a parenthesis and an await", () => {
    expect(rulesOf("const a = c.req.query()['x'] as Row;")).toEqual(["unsafe-cast"]);
    expect(rulesOf("const a = (c.req.query()) as Row;")).toEqual(["unsafe-cast"]);
    expect(rulesOf("const a = (await c.req.json())! as Row;")).toEqual(["unsafe-cast"]);
    expect(rulesOf("const a = Schema.parse(x)['k'] as Row;")).toEqual(["parse-without-400"]);
  });

  it("finds the schema behind a parenthesis, a non-null, an await and an element access", () => {
    expect(rulesOf("const a = (z).string().catch('x');")).toEqual(["schema-catch"]);
    expect(rulesOf("const a = z!.string().catch('x');")).toEqual(["schema-catch"]);
    expect(rulesOf("const a = (await z).string().catch('x');")).toEqual(["schema-catch"]);
    expect(rulesOf("const a = schemas['row'].catch('x');")).toEqual([]);
  });

  it("does not take a call on a literal or a this chain for a schema", () => {
    expect(rulesOf("'x'.catch(y);\nthis.p.catch(y);")).toEqual([]);
  });
});

describe("details the mutation check pins down", () => {
  it("allows a block comment that starts with why", () => {
    expect(rulesOf("/* why: the unit is ms */\nconst a = 1;")).toEqual([]);
  });

  it("puts a count violation on the sixth comment by position, trailing comments included", () => {
    const code = "const a = 1; // why: a\n// why: b\n// why: c\n// why: d\n// why: e\n// why: f\nconst z = 1;";
    expect(checkFile("a.ts", code)).toEqual([{ file: "a.ts", line: 6, rule: "comment-count" }]);
  });

  it("orders comment and code violations by position", () => {
    expect(checkFile("a.ts", "// the answer\nconst B = z.object({});")).toEqual([
      { file: "a.ts", line: 1, rule: "comment-not-why" },
      { file: "a.ts", line: 2, rule: "strict-object" },
    ]);
  });

  it("counts lines from the first line", () => {
    expect(checkFile("a.ts", "\nconst B = z.object({});")[0]!.line).toBe(2);
  });

  it("does not call a one-word or half-formed comment code", () => {
    expect(rulesOf("// hello\nconst a = 1;")).toEqual(["comment-not-why"]);
    expect(rulesOf("// foo(bar baz)\nconst a = 1;")).toEqual(["comment-not-why"]);
  });

  it("accepts a one-character reason after a directive", () => {
    expect(rulesOf("// @ts-expect-error x\nconst a: number = 'x';")).toEqual([]);
  });

  it("accepts the vitest environment directive with its environment", () => {
    expect(rulesOf("// @vitest-environment happy-dom\nconst a = 1;")).toEqual([]);
  });

  it("does not take a cast of a local call for external data", () => {
    expect(rulesOf("const a = load() as Row;")).toEqual([]);
  });

  it("still flags a parse in a function that only mentions another number", () => {
    expect(rulesOf("export const read = (x: unknown) => { Query.parse(x); return 200; };")).toEqual(["parse-without-400"]);
  });

  it("parses JSX in tsx files and plain scripts in mjs files", () => {
    expect(rulesOf("export const A = () => <p>{/* the answer */}</p>;", "a.tsx")).toEqual(["comment-not-why"]);
    expect(rulesOf("export const a = () => 1; // the answer", "a.mjs")).toEqual(["comment-not-why"]);
  });

  it("rejects baseline counts that are not positive whole numbers", () => {
    for (const count of ["1.5", '"2"', "-1", "null"]) expect(() => parseBaseline(`{"a":{"strict-object":${count}}}`)).toThrow();
    expect(() => parseBaseline('{"a":5}')).toThrow();
  });
});
