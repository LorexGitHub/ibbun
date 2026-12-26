import { readFileSync } from "node:fs";
import { Signer } from "@aws-sdk/rds-signer";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { z } from "zod";
import { retryConflicts } from "./conflict.ts";
import { DatabaseUrl, parseOptions, parseTuningEnv } from "./env.ts";

export type Db = NodePgDatabase & { $client: pg.Pool };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

export type TokenSigner = (target: { hostname: string; port: number; username: string; region: string }) => Promise<string>;

export type DbOptions = {
  max?: number;
  iamRegion?: string;
  signer?: TokenSigner;
};

// why: a paused Aurora Serverless v2 takes about 15 s to accept a connection
const DEFAULT_POOL_MAX = 10;
export const CONNECT_TIMEOUT_MS = 30_000;

const awsSigner: TokenSigner = (target) => new Signer(target).getAuthToken();

const rdsCa = () => readFileSync(new URL("../certs/rds-global-bundle.pem", import.meta.url), "utf8");

// why: pg parses a connectionString over the rest of the config, and a URL without a password gives `password: ""`, which would replace the token
const iamAuth = (connectionString: string, region: string, sign: TokenSigner): pg.PoolConfig => {
  const url = new URL(connectionString);
  const target = {
    hostname: url.hostname,
    port: Number(url.port || 5432),
    username: decodeURIComponent(url.username),
    region,
  };
  return {
    host: target.hostname,
    port: target.port,
    user: target.username,
    database: decodeURIComponent(url.pathname.slice(1)),
    password: () => sign(target),
    ssl: { ca: rdsCa(), rejectUnauthorized: true },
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
