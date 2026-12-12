import { text } from "../../parse.ts";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Texts } from "@ibbun/progress";
import { definePlan, type Kind, type Services } from "../kind.ts";
import { factsOf, subjects, writePassageDraft } from "../passage/draft.ts";
import { idsOf, lengthRange, savePlan } from "../passage/plan.ts";
import { contextOf, reasonOf, type BatchContext } from "./context.ts";
import { earlierItems, levelProgress, levelsByItem } from "./earlier.ts";
import { earlierItemCount, passageType, targetLength } from "./plan-numbers.ts";

export const TEMPLATE_VERSION = "reading-passage/1";

export const Passage = z.strictObject({
  title: text(200),
  sentences: z.array(z.strictObject({ text: text(500), translationEn: text(1000) })).min(1).max(200),
  cast: z.array(text(300)).min(1).max(20),
  episodeSummary: text(5000),
});
type Passage = z.output<typeof Passage>;

const SYSTEM = `You write short Japanese reading passages for JLPT learners, as episodes of a continuing story. Use only vocabulary and grammar at or below the stated JLPT level, apart from the items you are asked to use. Give every sentence an accurate English translation. Answer only in the requested JSON shape.`;

export const passageIdOf = ({ learnerId, itemIds }: BatchContext): string => {
  const bytes = createHash("sha256").update(`${learnerId}\n${[...itemIds].sort().join("\n")}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const story = (previous: { cast: string[]; episodeSummary: string } | undefined) =>
  previous
    ? [`Recurring cast and setting: ${previous.cast.join("、")}`, `Story so far: ${previous.episodeSummary}`, "Continue the story with the next episode."]
    : ["This is the first episode: invent a small recurring cast and a setting that suit the level."];

type Attempt = { texts: Texts; now: () => Date; request: GenerationRequest; context: BatchContext; episode: number; type: string };

const recordBatchText = async ({ texts, now, request, context, episode, type }: Attempt, { cast, episodeSummary }: Passage) => {
  const recorded = (await texts.batchTexts(context.learnerId)).some((t) => t.passageId === request.targetId);
  if (recorded) return;
  await texts.record({
    kind: "batch",
    learnerId: context.learnerId,
    passageId: request.targetId,
    at: now().toISOString(),
    level: context.level,
    episode,
    studyItemIds: context.itemIds,
    episodeSummary,
    cast,
    passageType: type,
  });
};

const plan = async (auth: Authoring, request: GenerationRequest, feedback: string | undefined, { progress, texts, now }: Services) => {
  const context = contextOf(request.reason);
  if (!context) return null;
  const batch = await subjects(auth, context.itemIds);
  if (!batch.length) return null;

  const [past, met, levels] = await Promise.all([texts.batchTexts(context.learnerId), progress.items(context.learnerId), levelsByItem(auth)]);
  const previous = past.filter((t) => t.level === context.level && t.passageId !== request.targetId);
  const episode = previous.length + 1;
  const length = targetLength(context.level, levelProgress(met, levels, context.level));
  const type = passageType(context.level, episode);
  const earlier = await subjects(auth, earlierItems(met, levels, context.level, context.itemIds, earlierItemCount(length)));
  await savePlan(auth, request, reasonOf({ ...context, plan: { givenIds: idsOf(earlier), length: lengthRange(length) } }));
  const level = context.level === "unlevelled" ? "N1 (anything the Learner knows or that has a JLPT level)" : context.level;

  const prompt = [
    `Write episode ${episode} as a ${type} of about ${length} characters, at JLPT level ${level} or easier.`,
    ...story(previous.at(-1)),
    "Use every one of these items:",
    ...factsOf(batch),
    ...(earlier.length ? ["Bring back as many of these earlier items as read naturally:", ...factsOf(earlier)] : []),
    ...(feedback ? [`The previous attempt was rejected: ${feedback}`] : []),
  ].join("\n");

  const attempt: Attempt = { texts, now, request, context, episode, type };
  const used = [...batch, ...earlier];
  return definePlan({
    templateVersion: TEMPLATE_VERSION,
    system: SYSTEM,
    prompt,
    output: Passage,
    inputs: factsOf(used),
    async write(output, run) {
      const { title, sentences } = output;
      await writePassageDraft(auth, request.targetId, run, used.flatMap((s) => s.recordIds), {
        title,
        form: "prose",
        comprehensionQuestions: [],
        sentences: sentences.map((s) => ({ ...s, speaker: null })),
      });
      await recordBatchText(attempt, output);
    },
  });
};

export const readingPassage: Kind = { name: "batch-text", plan };
