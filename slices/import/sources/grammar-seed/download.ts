import type { JlptLevel } from "@ibbun/shared";
import { z } from "zod";
import { parsed } from "../parsed.ts";
import { get, patient, pickReleaseFields, type Fetch } from "../release.ts";
import { parseHanabira, type HanabiraPoint } from "./hanabira.ts";
import { parseTanos, type TanosEntry } from "./tanos.ts";

export const LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];

const HANABIRA = "tristcoil/hanabira.org-japanese-content";
const TANOS_SNAPSHOT = "2020";

export type GrammarSources = {
  hanabiraCommit: string;
  tanosSnapshot: string;
  hanabira: HanabiraPoint[];
  tanos: TanosEntry[];
};

const text = async (fetchImpl: Fetch, url: string) => (await get(fetchImpl, url, "*/*")).text();

const hanabiraFile = (level: JlptLevel) => `grammar_json/grammar_ja_${level}_full_alphabetical_0001.json`;
const tanosPage = (level: JlptLevel) => `https://web.archive.org/web/${TANOS_SNAPSHOT}id_/http://www.tanos.co.uk/jlpt/jlpt${level.slice(1)}/grammar/`;

const CommitSha = z.strictObject({ sha: z.string().min(1).max(64) });

const latestCommit = async (fetchImpl: Fetch): Promise<string> => {
  const body = await (await get(fetchImpl, `https://api.github.com/repos/${HANABIRA}/commits/HEAD`, "application/vnd.github+json")).json();
  return parsed(CommitSha, pickReleaseFields(body, "the hanabira commit lookup", ["sha"]), "the hanabira commit lookup").sha;
};

export const downloadGrammarSources = async (once: Fetch = fetch): Promise<GrammarSources> => {
  const fetchImpl = patient(once);
  const hanabiraCommit = await latestCommit(fetchImpl);
  const raw = `https://raw.githubusercontent.com/${HANABIRA}/${hanabiraCommit}/`;
  const hanabira = await Promise.all(LEVELS.map(async (level) => parseHanabira(level, await text(fetchImpl, raw + hanabiraFile(level)))));
  const tanos = await Promise.all(LEVELS.map(async (level) => parseTanos(level, await text(fetchImpl, tanosPage(level)))));
  return { hanabiraCommit, tanosSnapshot: TANOS_SNAPSHOT, hanabira: hanabira.flat(), tanos: tanos.flat() };
};
