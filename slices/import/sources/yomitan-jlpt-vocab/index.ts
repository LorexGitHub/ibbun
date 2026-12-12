import { get, parseTag, type Fetch } from "../release.ts";
import type { RawFile, Source } from "../../server/source.ts";
import { LEVELS, fileOf, parseLevels } from "./parse.ts";

const REPO = "stephenmk/yomitan-jlpt-vocab";
const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;
const csvUrl = (tag: string, file: string) => `https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(tag)}/original_data/${file}`;

export const yomitanSource = (fetchImpl: Fetch = fetch, report: (line: string) => void = console.info): Source<"yomitan"> => ({
  dataset: "yomitan",
  latest: async () => parseTag(await (await get(fetchImpl, LATEST, "application/vnd.github+json")).json(), `${REPO} latest release`),
  download: (version) =>
    Promise.all(
      LEVELS.map(async (level): Promise<RawFile> => {
        const name = fileOf(level);
        return { name, bytes: new Uint8Array(await (await get(fetchImpl, csvUrl(version, name), "text/csv")).arrayBuffer()) };
      }),
    ),
  parse: (files) => parseLevels(files.map((f) => ({ name: f.name, text: new TextDecoder().decode(f.bytes) })), report),
});
