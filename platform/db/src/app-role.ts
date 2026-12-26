import type { Dialect } from "./statements.ts";

type Run = (statement: string) => Promise<{ rows: unknown[] }>;
type Create = (statement: string) => Promise<void>;

const ROLE = "ibbun_app";

export const createAppRole = async (run: Run, create: Create, dialect: Dialect, iamRole?: string): Promise<void> => {
  // why: only a local or CI Postgres gets a password; DSQL signs in with IAM tokens
  const password = dialect === "dsql" ? "" : ` PASSWORD '${ROLE}'`;
  // why: roles belong to the whole server, so another database may have made this one
  if (!(await run(`SELECT 1 FROM pg_roles WHERE rolname = '${ROLE}'`)).rows.length) await create(`CREATE ROLE ${ROLE} WITH LOGIN${password}`);
  if (dialect === "dsql" && iamRole) await run(`AWS IAM GRANT ${ROLE} TO '${iamRole}'`);
};

export const createSchema = async (run: Run, create: Create, schema: string): Promise<void> => {
  await create(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
  await run(`GRANT USAGE ON SCHEMA "${schema}" TO ${ROLE}`);
  await run(`ALTER DEFAULT PRIVILEGES IN SCHEMA "${schema}" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${ROLE}`);
  await run(`ALTER DEFAULT PRIVILEGES IN SCHEMA "${schema}" GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO ${ROLE}`);
};
