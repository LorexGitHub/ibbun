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

const TRIES = 3;

export const patient = (fetchImpl: Fetch): Fetch => async (input, init) => {
  for (let left = TRIES - 1; ; left--) {
    const response = await fetchImpl(input, init).catch((failure: unknown) => {
      if (left === 0) throw failure;
      return null;
    });
    if (response && (response.status < 500 || left === 0)) return response;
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
