import type { JlptLevel } from "@ibbun/shared";
import { get, patient, type Fetch } from "../release.ts";
import { parseHanabira, type HanabiraPoint } from "./hanabira.ts";
import { tanosPoints, type TanosEntry } from "./tanos.ts";

export const LEVELS: JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];

const HANABIRA = "tristcoil/hanabira.org-japanese-content";
// why: hanabira-review.json names points by their place in the files of this commit.
const HANABIRA_COMMIT = "1462bb37f0eb229fea58a18eb4855428bdbffa25";
const TANOS_SNAPSHOT = "2020";

export type GrammarSources = {
  hanabiraCommit: string;
  tanosSnapshot: string;
  hanabira: HanabiraPoint[];
  tanos: TanosEntry[];
};

const text = async (fetchImpl: Fetch, url: string) => (await get(fetchImpl, url, "*/*")).text();

const hanabiraFile = (level: JlptLevel) => `grammar_json/grammar_ja_${level}_full_alphabetical_0001.json`;

export const downloadGrammarSources = async (once: Fetch = fetch): Promise<GrammarSources> => {
  const fetchImpl = patient(once);
  const raw = `https://raw.githubusercontent.com/${HANABIRA}/${HANABIRA_COMMIT}/`;
  const hanabira = await Promise.all(LEVELS.map(async (level) => parseHanabira(level, await text(fetchImpl, raw + hanabiraFile(level)))));
  return { hanabiraCommit: HANABIRA_COMMIT, tanosSnapshot: TANOS_SNAPSHOT, hanabira: hanabira.flat(), tanos: tanosPoints() };
};
