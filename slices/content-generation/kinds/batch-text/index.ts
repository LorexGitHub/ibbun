import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { BatchText, Texts } from "@ibbun/progress";
import { definePlan, type FeedbackSource, type Kind, type Services } from "../kind.ts";
import { levelProgress, earlierItems, levelsByItem } from "../passage/earlier.ts";
import { factsOf, subjects, writePassageDraft } from "../passage/draft.ts";
import { idsOf, savePlan } from "../passage/plan.ts";
import { earlierItemCount, targetLength } from "../passage/plan-numbers.ts";
import { contextOf, reasonOf, type BatchContext } from "./context.ts";
import { draftOf } from "./draft.ts";
import { batchLength } from "./length.ts";
import { pointsOf } from "./points-of.ts";
import { BatchTextOutput, buildFixPrompt, buildPrompt, PARTS, pickGenre, pickParts, retell, seededRng, type BuiltPrompt, type Genre, type Parts, type PartsPick, type PartsRequest, type PromptInput } from "./prompt/index.ts";
import { sentencesOf } from "./sentences.ts";

export const TEMPLATE_VERSION = "batch-text/4";

type Fresh = PromptInput & { story: BatchText["story"] };

type Recorded = { texts: Texts; now: () => Date; request: GenerationRequest; context: BatchContext; episode: number; genre: Genre; story: PartsPick["story"] };

const recordBatchText = async ({ texts, now, request, context, episode, genre, story }: Recorded) => {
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
    story,
  });
};

// why: the reviewer judges a text whose record has no story as everyday life
const EVERYDAY: Parts = { ...PARTS, worlds: PARTS.worlds.filter((world) => world.id === "everyday") };

const partsFor = (own: BatchText | undefined, asked: Omit<PartsRequest, "parts">): PartsPick => {
  const told = own?.story && retell(own.story, PARTS);
  return told ? told : pickParts({ ...asked, parts: own ? EVERYDAY : PARTS });
};

const keptStory = (own: BatchText | undefined, parts: PartsPick) => (own ? own.story : parts.story);

const rewrite = (draft: BatchTextOutput, feedback: string, source: FeedbackSource, fresh: Fresh): BuiltPrompt => {
  const lines = feedback.split("\n").filter((line) => line.trim() !== "");
  return buildFixPrompt(draft, source === "review" ? { kind: "review", problems: lines } : { kind: "checks", failures: lines }, fresh);
};

const refused = (context: BatchContext, request: GenerationRequest, feedback: string | undefined, source: FeedbackSource, draft: unknown, retries: number): boolean =>
  Boolean(feedback) && (source === "checks" ? request.attempts > retries : Boolean(draft) && context.fixed === true);

const promptFor = (feedback: string | undefined, draft: BatchTextOutput | undefined, source: FeedbackSource, fresh: Fresh): BuiltPrompt =>
  feedback && draft ? rewrite(draft, feedback, source, fresh) : buildPrompt(fresh);

const plan = async (auth: Authoring, request: GenerationRequest, feedback: string | undefined, { progress, texts, now, batchTextRetries }: Services, source: FeedbackSource = "checks") => {
  const context = contextOf(request.reason);
  if (!context) return null;
  const basedOn = await auth.version(request.targetId);
  const batch = await subjects(auth, context.itemIds);
  const draft = feedback ? await draftOf(auth, request.targetId) : undefined;
  if (!batch.length || refused(context, request, feedback, source, draft, batchTextRetries)) return null;

  const [past, met, levels] = await Promise.all([texts.batchTexts(context.learnerId), progress.items(context.learnerId), levelsByItem(auth)]);
  const own = past.find((t) => t.passageId === request.targetId);
  const others = past.filter((t) => t.passageId !== request.targetId);
  const progressTarget = targetLength(context.level, levelProgress(met, levels, context.level));
  const earlier = await subjects(auth, earlierItems(met, levels, context.level, context.itemIds, earlierItemCount(progressTarget)));
  const { target, min, max } = batchLength(context.level, progressTarget, batch.length);
  const pool = await pointsOf(auth, context.itemIds);
  const rng = seededRng(request.targetId);
  const parts = partsFor(own, { points: pool, level: context.level, target, history: others.map((t) => t.story), rng });
  const genre = pickGenre(context.learnerId, others.flatMap((t) => (t.passageType ? [t.passageType] : [])), parts.world.genres);
  const fixed = source === "review" && feedback && draft ? { fixed: true as const } : {};
  await savePlan(auth, request, reasonOf({ ...context, plan: { givenIds: idsOf(earlier), length: { min, max } }, ...fixed }));

  const built = promptFor(feedback, draft, source, { points: pool, earlier: factsOf(earlier), genre, parts, story: keptStory(own, parts), level: context.level, length: { target, min, max }, rng });
  const used = [...batch, ...earlier];
  const recorded: Recorded = { texts, now, request, context, episode: others.length + 1, genre, story: parts.story };
  return definePlan({
    templateVersion: TEMPLATE_VERSION,
    system: built.system,
    prompt: built.prompt,
    output: BatchTextOutput,
    inputs: factsOf(used),
    async write({ title, text }, run) {
      await writePassageDraft(auth, request.targetId, basedOn, run, used.flatMap((s) => s.recordIds), {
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
