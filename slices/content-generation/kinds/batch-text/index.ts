import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Texts } from "@ibbun/progress";
import { definePlan, type FeedbackSource, type Kind, type Services } from "../kind.ts";
import { levelProgress, earlierItems, levelsByItem } from "../passage/earlier.ts";
import { factsOf, subjects, writePassageDraft } from "../passage/draft.ts";
import { idsOf, lengthRange, savePlan } from "../passage/plan.ts";
import { earlierItemCount, targetLength } from "../passage/plan-numbers.ts";
import { InvalidReason } from "../passage/reason.ts";
import { contextOf, reasonOf, type BatchContext } from "./context.ts";
import { draftOf } from "./draft.ts";
import { BatchTextOutput, buildFixPrompt, buildPrompt, pickGenre, pickSetting, pointsFor, seededRng, type BuiltPrompt, type Genre, type PromptInput } from "./prompt/index.ts";
import { sentencesOf } from "./sentences.ts";

export const TEMPLATE_VERSION = "batch-text/1";

const points = (ids: BatchContext["itemIds"]) => {
  try {
    return pointsFor(ids);
  } catch (error) {
    throw new InvalidReason(error instanceof Error ? error.message : String(error));
  }
};

type Recorded = { texts: Texts; now: () => Date; request: GenerationRequest; context: BatchContext; episode: number; genre: Genre };

const recordBatchText = async ({ texts, now, request, context, episode, genre }: Recorded) => {
  if ((await texts.batchTexts(context.learnerId)).some((t) => t.passageId === request.targetId)) return;
  await texts.record({
    kind: "batch",
    learnerId: context.learnerId,
    passageId: request.targetId,
    at: now().toISOString(),
    level: context.level,
    episode,
    studyItemIds: context.itemIds,
    episodeSummary: "",
    cast: [],
    passageType: genre.id,
  });
};

const rewrite = (draft: BatchTextOutput, feedback: string, source: FeedbackSource): BuiltPrompt => {
  const lines = feedback.split("\n").filter((line) => line.trim() !== "");
  return buildFixPrompt(draft, source === "review" ? { kind: "review", problems: lines } : { kind: "checks", failures: lines });
};

const refused = (context: BatchContext, request: GenerationRequest, feedback: string | undefined, source: FeedbackSource, draft: unknown, retries: number): boolean =>
  Boolean(feedback) && (source === "checks" ? request.attempts > retries : Boolean(draft) && context.fixed === true);

const promptFor = (feedback: string | undefined, draft: BatchTextOutput | undefined, source: FeedbackSource, fresh: PromptInput): BuiltPrompt =>
  feedback && draft ? rewrite(draft, feedback, source) : buildPrompt(fresh);

const plan = async (auth: Authoring, request: GenerationRequest, feedback: string | undefined, { progress, texts, now, batchTextRetries }: Services, source: FeedbackSource = "checks") => {
  const context = contextOf(request.reason);
  if (!context) return null;
  const batch = await subjects(auth, context.itemIds);
  const draft = feedback ? await draftOf(auth, request.targetId) : undefined;
  if (!batch.length || refused(context, request, feedback, source, draft, batchTextRetries)) return null;

  const [past, met, levels] = await Promise.all([texts.batchTexts(context.learnerId), progress.items(context.learnerId), levelsByItem(auth)]);
  const others = past.filter((t) => t.passageId !== request.targetId);
  const length = targetLength(context.level, levelProgress(met, levels, context.level));
  const earlier = await subjects(auth, earlierItems(met, levels, context.level, context.itemIds, earlierItemCount(length)));
  const pool = points(context.itemIds);
  const rng = seededRng(request.targetId);
  const genre = pickGenre(context.learnerId, others.length);
  const fixed = source === "review" && feedback && draft ? { fixed: true as const } : {};
  await savePlan(auth, request, reasonOf({ ...context, plan: { givenIds: idsOf(earlier), length: lengthRange(length) }, ...fixed }));

  const level = context.level === "unlevelled" ? null : context.level;
  const built = promptFor(feedback, draft, source, { points: pool, earlier: factsOf(earlier), genre, setting: pickSetting(pool, rng).setting, level, length, rng });
  const used = [...batch, ...earlier];
  const recorded: Recorded = { texts, now, request, context, episode: others.length + 1, genre };
  return definePlan({
    templateVersion: TEMPLATE_VERSION,
    system: built.system,
    prompt: built.prompt,
    output: BatchTextOutput,
    inputs: factsOf(used),
    async write({ title, text }, run) {
      await writePassageDraft(auth, request.targetId, run, used.flatMap((s) => s.recordIds), {
        title,
        form: "prose",
        comprehensionQuestions: [],
        sentences: sentencesOf(text).map((line) => ({ text: line, translationEn: null, speaker: null })),
      });
      await recordBatchText(recorded);
    },
  });
};

export const batchText: Kind = { name: "batch-text", plan };
