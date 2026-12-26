import pg from "pg";

type Query = (text: string, values?: unknown[]) => Promise<pg.QueryResult>;
type Wrap = (query: Query) => Query;

const wrapped = (pool: pg.Pool, wrap: Wrap): pg.Pool =>
  ({
    connect: async () => {
      const client = await pool.connect();
      const query: Query = (text, values) => client.query(text, values);
      return {
        query: wrap(query),
        release: () => void query("ROLLBACK").then(() => client.release()),
      };
    },
  }) as unknown as pg.Pool;

export const counting = (pool: pg.Pool) => {
  const seen: string[] = [];
  return { seen, pool: wrapped(pool, (query) => (text, values) => (seen.push(text), query(text, values))) };
};

export const dyingAt = (pool: pg.Pool, at: number, reached: "before" | "after"): pg.Pool => {
  let count = 0;
  return wrapped(pool, (query) => async (text, values) => {
    if (count++ < at) return query(text, values);
    if (count === at + 1 && reached === "after") await query(text, values).catch(() => undefined);
    throw new Error("connection lost");
  });
};

export const dsqlError = (message: string, code: string) => Object.assign(new pg.DatabaseError(message, 0, "error"), { code });

const kindOf = (text: string) => (/^\s*(CREATE|ALTER|DROP|GRANT)\b/i.test(text) ? ["schema"] : /^\s*(INSERT|UPDATE|DELETE)\b/i.test(text) ? ["data"] : []);

const transactionRules = () => {
  let kinds: string[] = [];
  let open = false;
  return (text: string) => {
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(text)) {
      kinds = [];
      open = text === "BEGIN";
      return;
    }
    kinds = [...(open ? kinds : []), ...kindOf(text)];
    if (kinds.includes("schema") && kinds.length > 1) throw dsqlError("one DDL statement per transaction, and no DML with it", "0A000");
  };
};

export const createJobsTable = (pool: pg.Pool) =>
  pool.query("CREATE SCHEMA sys; CREATE TABLE sys.jobs (job_id text PRIMARY KEY, status text NOT NULL, details text)");

export const withDsqlRules = (pool: pg.Pool, jobStatus: (job: number) => string = () => "completed"): pg.Pool => {
  const check = transactionRules();
  let jobs = 0;
  const startJob = async (query: Query, text: string) => {
    await query(text.replace(" ASYNC", ""));
    const job = `job-${++jobs}`;
    await query("INSERT INTO sys.jobs VALUES ($1, $2, 'as told')", [job, jobStatus(jobs)]);
    return { rows: [{ job_id: job }] } as unknown as pg.QueryResult;
  };
  return wrapped(pool, (query) => async (text, values) => {
    check(text);
    if (/TRUNCATE|^CREATE (UNIQUE )?INDEX (?!ASYNC)/.test(text)) throw dsqlError("unsupported statement", "0A000");
    return / ASYNC /.test(text) ? startJob(query, text) : query(text, values);
  });
};
