import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import pg from "pg";

export type TestPostgres = { url: string; stop: () => Promise<void> };

export const startTestPostgres = async (): Promise<TestPostgres> => {
  const server = process.env.TEST_DATABASE_URL;
  return server ? createDatabaseOn(server) : startPglite();
};

const onServer = async (serverUrl: string, statement: string) => {
  const client = new pg.Client({ connectionString: serverUrl });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
};

const createDatabaseOn = async (serverUrl: string): Promise<TestPostgres> => {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await onServer(serverUrl, `CREATE DATABASE "${name}"`);
  // why: a migration commits after every statement, and a test database does not need each commit on disk
  await onServer(serverUrl, `ALTER DATABASE "${name}" SET synchronous_commit = off`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return {
    url: url.toString(),
    stop: () => onServer(serverUrl, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`),
  };
};

const startPglite = async (): Promise<TestPostgres> => {
  const pglite = await PGlite.create();
  const server = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port: 0 });
  await server.start();
  const url = `postgres://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  return {
    url,
    stop: async () => {
      await server.stop();
      await pglite.close();
    },
  };
};
