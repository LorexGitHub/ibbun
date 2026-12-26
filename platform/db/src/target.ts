import { createDb, type Db } from "./client.ts";
import { DatabaseUrl } from "./env.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "host.docker.internal"]);

const REDIRECTS = ["host", "hostaddr", "port"];

export type DatabaseMode = "local" | "online";

export type DatabaseTarget = {
  url: string;
  mode: DatabaseMode;
  display: string;
  iamRegion: string | undefined;
};

export type ResolveTargetOptions = {
  online: boolean;
  urlVar?: string;
  iamRegionVar?: string;
};

export const isLocalHost = (hostname: string): boolean => LOCAL_HOSTS.has(hostname.toLowerCase());

const parseUrl = (rawUrl: string, name: string): URL => {
  const parsed = DatabaseUrl.safeParse(rawUrl);
  if (!parsed.success) throw new Error(`invalid ${name}: must be a postgres:// URL naming one database`);
  return new URL(parsed.data);
};

const formatUrl = (url: URL): string => {
  const port = url.port ? `:${url.port}` : "";
  return `${url.protocol}//${url.hostname}${port}/${decodeURIComponent(url.pathname.slice(1))}`;
};

export const describeDatabaseUrl = (rawUrl: string): string => formatUrl(parseUrl(rawUrl, "database URL"));

export const splitOnlineFlag = (args: readonly string[]): { online: boolean; rest: string[] } => {
  const rest: string[] = [];
  let online = false;
  for (const arg of args) {
    if (arg !== "--online") {
      rest.push(arg);
      continue;
    }
    if (online) throw new Error("--online may only be passed once");
    online = true;
  }
  return { online, rest };
};

export const resolveDatabaseTarget = (
  env: NodeJS.ProcessEnv,
  { online, urlVar = "DATABASE_URL", iamRegionVar = "DATABASE_IAM_REGION" }: ResolveTargetOptions,
): DatabaseTarget => {
  const raw = env[urlVar];
  if (raw === undefined) throw new Error(`${urlVar} is not set`);
  const parsed = parseUrl(raw, urlVar);
  const redirect = REDIRECTS.find((key) => parsed.searchParams.has(key));
  if (redirect) throw new Error(`invalid ${urlVar}: name the server in the URL itself, not in a "${redirect}" parameter`);
  const display = formatUrl(parsed);
  const local = isLocalHost(parsed.hostname);
  if (!online && !local) throw new Error(`refusing to use non-local ${urlVar} (${display}) without --online`);
  if (online && local) throw new Error(`--online requires a non-local ${urlVar}, got ${display}`);
  // why: empty string explicitly disables IAM signing in createDb when a leftover env var is set
  const iamRegion = online ? env[iamRegionVar] : "";
  return { url: raw, mode: online ? "online" : "local", display, iamRegion };
};

export const announceDatabaseTarget = (
  target: DatabaseTarget,
  label = "database",
  write: (line: string) => void = (line) => console.error(line),
): void => {
  write(`${label}: ${target.mode} (${target.display})`);
};

export const claimDatabaseTarget = (
  env: NodeJS.ProcessEnv,
  options: ResolveTargetOptions & { label?: string },
  write?: (line: string) => void,
): DatabaseTarget => {
  const target = resolveDatabaseTarget(env, options);
  announceDatabaseTarget(target, options.label, write);
  const { iamRegionVar = "DATABASE_IAM_REGION" } = options;
  if (target.mode === "local") delete env[iamRegionVar];
  return target;
};

export const openDatabaseTarget = (
  env: NodeJS.ProcessEnv,
  options: ResolveTargetOptions & { max?: number; label?: string },
): Db => {
  const target = resolveDatabaseTarget(env, options);
  announceDatabaseTarget(target, options.label);
  return createDb(target.url, { max: options.max, iamRegion: target.iamRegion });
};
