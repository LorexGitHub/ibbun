import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { parsed } from "./parsed.ts";

const Envelope = z.record(z.string(), z.unknown());
const Release = z.strictObject({
  tag_name: z.string().min(1).max(256),
  assets: z.array(z.strictObject({ name: z.string().min(1).max(512), browser_download_url: z.url() })).max(1000),
});
const Tag = z.strictObject({ tag_name: z.string().min(1).max(256) });

// why: the GitHub API envelope carries dozens of fields ibbun never reads and GitHub adds more; only the fields we pick are strict
export const pickReleaseFields = (body: unknown, what: string, keys: readonly string[]): Record<string, unknown> => {
  const envelope = parsed(Envelope, body, what);
  return Object.fromEntries(keys.map((key) => [key, envelope[key]]));
};

export const parseTag = (body: unknown, what: string): string => parsed(Tag, pickReleaseFields(body, what, ["tag_name"]), what).tag_name;
export type Release = z.output<typeof Release>;

export type Fetch = typeof fetch;

export type Wait = (ms: number) => Promise<unknown>;

const TRIES = 3;
const BACKOFF_MS = 60_000;
const LONGEST_WAIT_MS = 120_000;

const waitAsked = (response: Response, attempt: number): number => {
  const seconds = /^\d+$/.exec(response.headers.get("retry-after") ?? "");
  return seconds ? Number(seconds[0]) * 1000 : BACKOFF_MS * attempt;
};

const waitBeforeRetry = (response: Response, attempt: number): number | null => {
  if (response.status >= 500) return 0;
  if (response.status !== 429) return null;
  const ms = waitAsked(response, attempt);
  return ms <= LONGEST_WAIT_MS ? ms : null;
};

export const patient = (fetchImpl: Fetch, wait: Wait = sleep): Fetch => async (input, init) => {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === TRIES;
    const response = await fetchImpl(input, init).catch((failure: unknown) => {
      if (last) throw failure;
      return null;
    });
    if (!response) continue;
    const ms = last ? null : waitBeforeRetry(response, attempt);
    if (ms === null) return response;
    if (ms > 0) await wait(ms);
  }
};

export const get = async (fetchImpl: Fetch, url: string, accept: string) => {
  const response = await fetchImpl(url, { headers: { accept, "user-agent": "ibbun-import" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
};

export const githubRelease = async (fetchImpl: Fetch, repo: string, tag?: string): Promise<Release> => {
  const url = `https://api.github.com/repos/${repo}/releases/${tag ? `tags/${encodeURIComponent(tag)}` : "latest"}`;
  const body = await (await get(fetchImpl, url, "application/vnd.github+json")).json();
  const picked = pickReleaseFields(body, `${repo} release`, ["tag_name", "assets"]);
  const assets = Array.isArray(picked.assets) ? picked.assets.map((a) => pickReleaseFields(a, `${repo} release asset`, ["name", "browser_download_url"])) : picked.assets;
  return parsed(Release, { ...picked, assets }, `${repo} release`);
};

export const release = (fetchImpl: Fetch, tag?: string): Promise<Release> => githubRelease(fetchImpl, "scriptin/jmdict-simplified", tag);
