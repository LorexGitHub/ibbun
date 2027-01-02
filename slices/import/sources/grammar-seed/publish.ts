import { randomUUID } from "node:crypto";
import type { Authoring, MatcherRule, RecordTable } from "@ibbun/content-graph/authoring";
import { hanabiraReview, type Review, type ReviewedExample } from "./review.ts";
import { hanabiraRules, type Rules } from "./rules.ts";

export type PublishDeps = { authoring: Authoring; transact: <T>(work: (authoring: Authoring) => Promise<T>) => Promise<T> };
export type Published = { points: number; examples: number; corrected: number; retired: number; rules: number; unmatched: string[] };

const decider = { kind: "derived", process: "hanabira-review", version: "1" } as const;

const settledBySupervisor = async (auth: Authoring, recordId: string, outcomes: string[]) => {
  const latest = (await auth.decisions(recordId)).at(-1);
  return latest !== undefined && latest.decider.kind === "supervisor" && outcomes.includes(latest.outcome);
};

const refused = (auth: Authoring, recordId: string) => settledBySupervisor(auth, recordId, ["rejected", "retired"]);

const approve = async (auth: Authoring, recordTable: RecordTable, record: { id: string; approval: string }, expectedVersion: number) => {
  if (record.approval !== "approved") await auth.decide({ recordTable, recordId: record.id, expectedVersion, outcome: "approved", decider });
};

const hasExample = async (auth: Authoring, studyItemId: string) => (await auth.rows("example", { studyItemId, approval: "approved", retired: false })).length > 0;

const addExample = async (auth: Authoring, studyItemId: string, sentence: { id: string; provenanceId: string }, reviewed: ReviewedExample) => {
  const [point] = await auth.rows("grammarPoint", { studyItemId });
  const id = randomUUID();
  const answerId = randomUUID();
  const life = { approval: "draft", retired: false, provenanceId: sentence.provenanceId } as const;
  await auth.insert("example", [
    { id, sentenceId: sentence.id, studyItemId, ...spanOf(reviewed), targetSenseId: null, hint: point!.meaning, comprehensionQuestion: null, ...life },
  ]);
  await auth.insert("exampleAnswer", [{ id: answerId, exampleId: id, kind: "accepted", written: reviewed.blank, reading: reviewed.reading, message: null, ...life }]);
  await approve(auth, "exampleAnswer", { id: answerId, approval: life.approval }, 1);
  await approve(auth, "example", { id, approval: life.approval }, 1);
};

const spanOf = ({ spanStart, blank }: ReviewedExample) => ({ spanStart, spanEnd: spanStart + blank.length });

type Link = Awaited<ReturnType<typeof linksOf>>[number];
const linksOf = (auth: Authoring, grammarPointId: string) => auth.rows("sentenceDemonstratesGrammar", { grammarPointId, retired: false });

const decidedBySupervisor = async (auth: Authoring, recordIds: string[]) => {
  const decisions = await Promise.all(recordIds.map((id) => auth.decisions(id)));
  return decisions.flat().some(({ decider: { kind } }) => kind === "supervisor");
};

const correctExample = async (auth: Authoring, link: Link, text: string, reviewed: ReviewedExample): Promise<boolean> => {
  const [example] = await auth.rows("example", { sentenceId: link.sentenceId, studyItemId: link.grammarPointId, provenanceId: link.provenanceId, approval: "approved", retired: false });
  if (!example) return false;
  const written = text.slice(example.spanStart, example.spanEnd);
  const [answer] = await auth.rows("exampleAnswer", { exampleId: example.id, kind: "accepted", written, retired: false });
  if (!answer || (example.spanStart === reviewed.spanStart && written === reviewed.blank && answer.reading === reviewed.reading)) return false;
  const ids = [example.id, answer.id, link.id, link.sentenceId];
  const versions = await auth.versions(ids);
  if (await decidedBySupervisor(auth, ids)) return false;
  await auth.update("example", { id: example.id }, spanOf(reviewed), versions.get(example.id)!);
  await auth.update("exampleAnswer", { id: answer.id }, { written: reviewed.blank, reading: reviewed.reading }, versions.get(answer.id)!);
  await auth.update("sentenceDemonstratesGrammar", { id: link.id }, spanOf(reviewed), versions.get(link.id)!);
  return true;
};

type Outcome = "added" | "corrected" | "kept";

const publishSentence = async (auth: Authoring, provenanceId: string, link: Link, examples: Map<string, ReviewedExample>): Promise<Outcome> => {
  const versions = await auth.versions([link.id, link.sentenceId]);
  const linkVersion = versions.get(link.id)!;
  const [sentence] = await auth.rows("sentence", { id: link.sentenceId, provenanceId, retired: false });
  const reviewed = sentence && examples.get(sentence.text);
  if (!reviewed || (await refused(auth, sentence.id)) || (await refused(auth, link.id))) return "kept";
  if ((await auth.rows("example", { sentenceId: sentence.id, studyItemId: link.grammarPointId })).length) return (await correctExample(auth, link, sentence.text, reviewed)) ? "corrected" : "kept";
  await approve(auth, "sentence", sentence, versions.get(sentence.id)!);
  await auth.update("sentenceDemonstratesGrammar", { id: link.id }, spanOf(reviewed), linkVersion);
  await approve(auth, "sentenceDemonstratesGrammar", link, linkVersion + 1);
  await addExample(auth, link.grammarPointId, sentence, reviewed);
  return "added";
};

const approvePoint = async (auth: Authoring, item: { id: string; approval: string }, itemVersion: number) => {
  if (item.approval === "approved") return;
  const listed = () => auth.rows("levelCandidate", { studyItemId: item.id, kind: "list", retired: false });
  const versions = await auth.versions((await listed()).map((c) => c.id));
  for (const candidate of await listed()) await approve(auth, "levelCandidate", candidate, versions.get(candidate.id)!);
  await approve(auth, "studyItem", item, itemVersion);
};

const NOTHING = { added: 0, corrected: 0 };

const publishPoint = async (auth: Authoring, id: string, examples: Map<string, ReviewedExample>): Promise<{ added: number; corrected: number }> => {
  const itemVersion = await auth.version(id);
  const [item] = await auth.rows("studyItem", { id, retired: false });
  if (!item || (await refused(auth, id))) return NOTHING;
  const outcomes: Outcome[] = [];
  for (const link of await linksOf(auth, id)) outcomes.push(await publishSentence(auth, item.provenanceId, link, examples));
  const count = (outcome: Outcome) => outcomes.filter((o) => o === outcome).length;
  const added = count("added");
  if (added) await approvePoint(auth, item, itemVersion);
  return { added, corrected: count("corrected") };
};

const retireRepeat = async (auth: Authoring, id: string, keptId: string): Promise<boolean> => {
  const expectedVersion = await auth.version(id);
  const [item] = await auth.rows("studyItem", { id, retired: false });
  if (!item || (await settledBySupervisor(auth, id, ["approved"])) || !(await hasExample(auth, keptId))) return false;
  await auth.decide({ recordTable: "studyItem", recordId: id, expectedVersion, outcome: "retired", decider, reason: "repeats another hanabira Grammar Point" });
  return true;
};

const setRule = async (auth: Authoring, id: string, rule: MatcherRule): Promise<"set" | "unmatched" | "skipped"> => {
  const version = await auth.version(id);
  const [item] = await auth.rows("studyItem", { id, approval: "approved", retired: false });
  const [point] = item ? await auth.rows("grammarPoint", { studyItemId: id }) : [];
  if (!point || point.matcherRule) return "skipped";
  if ((await auth.checkMatcherRule(id, rule)).length) return "unmatched";
  await auth.update("grammarPoint", { studyItemId: id }, { matcherRule: rule }, version);
  return "set";
};

const setRules = async (transact: PublishDeps["transact"], ids: Map<string, string>, rules: Rules, published: Published) => {
  for (const [key, rule] of rules) {
    const id = ids.get(key);
    const outcome = id ? await transact((auth) => setRule(auth, id, rule)) : "skipped";
    if (outcome === "set") published.rules++;
    if (outcome === "unmatched") published.unmatched.push(key);
  }
};

const closeSuspensions = async (auth: Authoring) => {
  for (const { id, recordId } of await auth.queue({ reason: "suspended" })) if (recordId && (await hasExample(auth, recordId))) await auth.resolve(id);
};

export const publishHanabira = async ({ authoring, transact }: PublishDeps, review: Review = hanabiraReview(), rules: Rules = hanabiraRules()): Promise<Published> => {
  const ids = new Map((await authoring.rows("sourceKey", { dataset: "hanabira" })).map((k) => [k.upstreamKey, k.recordId]));
  const published: Published = { points: 0, examples: 0, corrected: 0, retired: 0, rules: 0, unmatched: [] };
  for (const [key, examples] of review.examples) {
    const id = ids.get(key);
    const { added, corrected } = id ? await transact((auth) => publishPoint(auth, id, examples)) : NOTHING;
    published.examples += added;
    published.corrected += corrected;
    if (added) published.points++;
  }
  for (const [key, sameAs] of review.repeats) {
    const [id, kept] = [ids.get(key), ids.get(sameAs)];
    if (id && kept && (await transact((auth) => retireRepeat(auth, id, kept)))) published.retired++;
  }
  await setRules(transact, ids, rules, published);
  await closeSuspensions(authoring);
  return published;
};
