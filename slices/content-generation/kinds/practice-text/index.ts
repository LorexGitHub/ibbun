import { z } from "zod";
import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Jobs } from "@ibbun/jobs";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import type { PracticeText, Texts } from "@ibbun/progress";
import { JlptLevel, LearnerId } from "@ibbun/shared";
import { parseStrict, text } from "../../parse.ts";
import { definePlan, type Kind, type Services } from "../kind.ts";
import { factsOf, subjects, writePassageDraft, type PassageDraft } from "../passage/draft.ts";
import { idsOf, lengthRange, savePlan, TextPlan } from "../passage/plan.ts";
import { reasonCodec } from "../passage/reason.ts";
import { earlierItems, levelsByItem } from "../passage/earlier.ts";
import { passageShape, type Shape } from "./plan-numbers.ts";

export const TEMPLATE_VERSION = "practice-text/1";
const KIND = "practice-text";

const Line = z.strictObject({ text: text(500), translationEn: text(1000) });

export const PracticePassage = z.strictObject({ title: text(200), sentences: z.array(Line).min(1).max(200) });

const PracticeContext = z.strictObject({ learnerId: LearnerId, practiceTextId: z.uuid(), plan: TextPlan.optional() });
const PracticePayload = z.strictObject({ learnerId: LearnerId, practiceTextId: z.uuid(), level: JlptLevel, kind: z.enum(["passage", "dialogue"]) });
type PracticeContext = z.output<typeof PracticeContext>;
const { reasonOf, contextOf } = reasonCodec(`${KIND} `, PracticeContext);

const SYSTEM = `You write Japanese practice texts for a JLPT learner who has cleared a level. Use only vocabulary and grammar at or below the stated JLPT level, apart from the items you are asked to use. Give every line an accurate English translation. Answer only in the requested JSON shape.`;

const findText = async (texts: Texts, { learnerId, practiceTextId }: PracticeContext): Promise<PracticeText | undefined> =>
  (await texts.practiceTexts(learnerId)).find((t) => t.id === practiceTextId);

const form = {
  shape: (t: PracticeText): Shape => passageShape(t.level, t.length, t.passageType),
  ask: (t: PracticeText, { size, type }: Shape) => [`Write ${type} of about ${size} characters, at JLPT level ${t.level} or easier.`],
  output: PracticePassage,
  draft: ({ title, sentences }: z.output<typeof PracticePassage>): PassageDraft => ({
    title,
    form: "prose",
    comprehensionQuestions: [],
    sentences: sentences.map((s) => ({ ...s, speaker: null })),
  }),
};

const weakestKnown = async (auth: Authoring, { progress }: Services, text: PracticeText, count: number) => {
  const [met, levels] = await Promise.all([progress.items(text.learnerId), levelsByItem(auth)]);
  const known = met.filter((p) => p.known);
  return subjects(auth, earlierItems(known, levels, text.level, [], count));
};

const plan = async (auth: Authoring, request: GenerationRequest, feedback: string | undefined, services: Services) => {
  const context = contextOf(request.reason);
  const text = context && (await findText(services.texts, context));
  if (!text) return null;

  const basedOn = await auth.version(request.targetId);
  const shape = form.shape(text);
  const weakest = await weakestKnown(auth, services, text, shape.weakest);
  await savePlan(auth, request, reasonOf({ ...context, plan: { givenIds: idsOf(weakest), length: lengthRange(shape.size) } }));
  const prompt = [
    ...form.ask(text, shape),
    ...(text.topic ? [`Topic: ${text.topic}`] : []),
    ...(weakest.length ? ["Use at least half of these items, which the Learner knows least well:", ...factsOf(weakest)] : []),
    ...(feedback ? [`The previous attempt was rejected: ${feedback}`] : []),
  ].join("\n");

  return definePlan({
    templateVersion: TEMPLATE_VERSION,
    system: SYSTEM,
    prompt,
    output: form.output,
    inputs: factsOf(weakest),
    write: (output, run) => writePassageDraft(auth, request.targetId, basedOn, run, weakest.flatMap((s) => s.recordIds), form.draft(output)),
  });
};

export const practiceText: Kind = { name: KIND, plan };

export const requestPracticeText = async ({ auth, jobs, texts }: { auth: Authoring; jobs: Jobs; texts: Texts }, payload: unknown) => {
  const { learnerId, practiceTextId } = parseStrict(PracticePayload, payload, "practice.generate payload");
  const context = { learnerId, practiceTextId };
  const text = await findText(texts, context);
  if (!text || (await auth.rows("generationRequest", { targetId: text.passageId, kind: KIND })).length) return;
  const request = await auth.requestGeneration({ targetId: text.passageId, kind: KIND, reason: reasonOf(context) });
  await jobs.enqueue(ContentGenerate, { requestId: request.id });
};
