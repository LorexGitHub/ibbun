import { DsqlSigner } from "@aws-sdk/dsql-signer";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { z } from "zod";
import { retryConflicts } from "./conflict.ts";
import { DatabaseUrl, parseOptions, parseTuningEnv } from "./env.ts";

export type Db = NodePgDatabase & { $client: pg.Pool };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

export type TokenSigner = (target: { hostname: string; username: string; region: string }) => Promise<string>;

export type DbOptions = {
  max?: number;
  iamRegion?: string;
  signer?: TokenSigner;
};

// why: an idle cluster, or a paused Aurora Serverless v2, can take many seconds to accept a connection
const DEFAULT_POOL_MAX = 10;
export const CONNECT_TIMEOUT_MS = 30_000;
// why: seconds; DSQL closes a connection after 60 minutes
const DSQL_CONNECTION_LIFETIME_S = 55 * 60;

const awsSigner: TokenSigner = ({ hostname, username, region }) => {
  const signer = new DsqlSigner({ hostname, region });
  return username === "admin" ? signer.getDbConnectAdminAuthToken() : signer.getDbConnectAuthToken();
};

// why: pg parses a connectionString over the rest of the config, and a URL without a password gives `password: ""`, which would replace the token
const iamAuth = (connectionString: string, region: string, sign: TokenSigner): pg.PoolConfig => {
  const url = new URL(connectionString);
  const target = { hostname: url.hostname, username: decodeURIComponent(url.username), region };
  return {
    host: target.hostname,
    port: Number(url.port || 5432),
    user: target.username,
    database: decodeURIComponent(url.pathname.slice(1)),
    password: () => sign(target),
    ssl: { rejectUnauthorized: true },
    maxLifetimeSeconds: DSQL_CONNECTION_LIFETIME_S,
  };
};

// why: a query outside a transaction is one of its own, so a conflict leaves nothing behind and it can always run again
const retryingQueries = (pool: pg.Pool): pg.Pool => {
  const query = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>;
  return Object.assign(pool, { query: (...args: unknown[]) => retryConflicts(() => query(...args)) });
};

export const createDb = (rawUrl: string, { signer = awsSigner, ...rawOptions }: DbOptions = {}): Db => {
  const urlParsed = DatabaseUrl.safeParse(rawUrl);
  if (!urlParsed.success) throw new Error(`invalid database URL: ${z.prettifyError(urlParsed.error)}`);
  const connectionString = urlParsed.data;
  const env = parseTuningEnv(process.env);
  const options = parseOptions(rawOptions);
  // why: an explicit empty iamRegion turns IAM off even where DATABASE_IAM_REGION is set
  const region = rawOptions.iamRegion === undefined ? env.DATABASE_IAM_REGION : options.iamRegion || undefined;
  return drizzle(
    retryingQueries(
      new pg.Pool({
        max: options.max ?? env.DATABASE_POOL_MAX ?? DEFAULT_POOL_MAX,
        connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
        ...(region ? iamAuth(connectionString, region, signer) : { connectionString }),
      }),
    ),
  );
};
