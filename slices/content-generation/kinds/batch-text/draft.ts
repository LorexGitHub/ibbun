import type { Authoring } from "@ibbun/content-graph/authoring";
import type { BatchTextOutput } from "./prompt/index.ts";

export const draftOf = async (auth: Authoring, passageId: string): Promise<BatchTextOutput | undefined> => {
  const [passage] = await auth.rows("readingPassage", { id: passageId });
  const links = (await auth.rows("passageContainsSentence", { passageId })).filter((l) => !l.retired).sort((a, b) => a.position - b.position);
  const sentences = await Promise.all(links.map(async (l) => (await auth.rows("sentence", { id: l.sentenceId }))[0]?.text));
  const lines = sentences.filter((s): s is string => s !== undefined);
  return passage && lines.length ? { title: passage.title, text: lines.join("\n") } : undefined;
};
