export type Dialect = "postgres" | "dsql";
export type Statement = { text: string; shape: string; changesData: boolean };

const TOKEN = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|\$(\w*)\$[\s\S]*?\$\1\$|;|[^;]/g;

const REFUSED: [RegExp, string][] = [
  [/^(BEGIN|START|COMMIT|END|ROLLBACK|ABORT|SAVEPOINT)\b/i, "the runner opens the transactions"],
  [/^DO\b/i, "a DO block can hide several schema changes; write them as statements"],
  [/^TRUNCATE\b/i, "DSQL has no TRUNCATE; use DELETE"],
  [/^CREATE\s+(LOCAL\s+|GLOBAL\s+)?TEMP/i, "DSQL has no temporary tables"],
  [/^(CREATE|ALTER)\s+TABLE\b[\s\S]*(\w\s*\[\s*\d*\s*\]|\sARRAY\b(?!\s*\[))/i, "DSQL has no array columns; use jsonb or a table"],
  [/^(CREATE|ALTER)\s+TABLE\b[\s\S]*\s(small|big)?serial\b/i, "DSQL has no serial; use GENERATED ALWAYS AS IDENTITY (CACHE 1)"],
  [/\bAS\s+IDENTITY(?!\s*\([^)]*\bCACHE\b)/i, "DSQL needs an explicit CACHE on an identity column"],
  [/^ALTER\s+TABLE\b[\s\S]*\bADD\b(?!\s+CONSTRAINT\b)[\s\S]*\b(NOT\s+NULL|DEFAULT|CHECK|REFERENCES|UNIQUE)\b/i, "DSQL adds a column with a name and a type only"],
  [/^ALTER\s+TABLE\b[\s\S]*\bADD\s+CONSTRAINT\b(?![\s\S]*\b(NOT\s+VALID|USING\s+INDEX)\b)/i, "DSQL adds a constraint only as NOT VALID; validate it in the next statement"],
  [/^ALTER\s+TABLE\b[\s\S]*\bALTER\b[\s\S]*\b(TYPE|SET\s+NOT\s+NULL)\b/i, "DSQL cannot change a column's type or make it NOT NULL"],
  [/^CREATE\s+(UNIQUE\s+)?INDEX\s+(ASYNC|CONCURRENTLY)\b/i, "write a plain CREATE INDEX; the runner adds ASYNC on DSQL"],
  [/^CREATE\s+(UNIQUE\s+)?INDEX\s+ON\b/i, "name the index, so that an interrupted build can be replaced"],
  [/^CREATE\s+(UNIQUE\s+)?INDEX\b[\s\S]*(\bUSING\b|_ops\b|\b(ASC|DESC)\b)/i, "DSQL indexes take no method, operator class or sort direction"],
];

const INDEX = /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+|"[^"]+")/i;

export const splitStatements = (sql: string): Statement[] => {
  const statements = [{ text: "", shape: "" }];
  for (const [token] of sql.matchAll(TOKEN)) {
    const current = statements.at(-1)!;
    if (token === ";") statements.push({ text: "", shape: "" });
    else if (/^(--|\/\*)/.test(token)) current.text += " ";
    else {
      current.text += token;
      current.shape += /^['$]./.test(token) ? "''" : token;
    }
  }
  return statements
    .map(({ text, shape }) => ({ text: text.trim(), shape: shape.trim() }))
    .filter(({ text }) => text)
    .map((s) => ({ ...s, changesData: /^(INSERT|UPDATE|DELETE|WITH)\b/i.test(s.shape) }));
};

export const refusal = ({ shape }: Statement): string | undefined => REFUSED.find(([pattern]) => pattern.test(shape))?.[1];

export const indexName = ({ shape }: Statement): string | undefined => INDEX.exec(shape)?.[1];

export const forDialect = ({ text, shape }: Statement, dialect: Dialect): string | null => {
  if (dialect === "postgres") return text;
  if (/^CREATE\s+TRIGGER\b[\s\S]*\bBEFORE\s+TRUNCATE\b/i.test(shape)) return null;
  if (/\bVALIDATE\s+CONSTRAINT\b/i.test(shape)) return text.replace(/^ALTER\s+TABLE\b/i, "ALTER TABLE ASYNC");
  return text.replace(/^(CREATE\s+(?:UNIQUE\s+)?INDEX)\b/i, "$1 ASYNC");
};

const ALREADY_THERE = ["42P06", "42P07", "42701", "42710", "42723"];
const ALREADY_GONE = ["3F000", "42P01", "42703", "42704", "42883"];

export const alreadyApplied = ({ shape }: Statement, code: string): boolean =>
  (/\b(DROP|RENAME)\b/i.test(shape) ? ALREADY_GONE : ALREADY_THERE).includes(code);
