import type { ContentGraph, ReadingPassage } from "@ibbun/content-graph";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { StudyItemId } from "@ibbun/shared";
import type { CardFace } from "../contract.ts";

export const pointsIn = (passage: ReadingPassage): StudyItemId[] => [...new Set(passage.sentences.flatMap((s) => s.grammarPoints.map((g) => g.grammarPointId)))];

export const facesOf = async (contentGraph: ContentGraph, ids: readonly StudyItemId[]): Promise<CardFace[]> => {
  const pages = await Promise.all(ids.map((id) => contentGraph.studyItem(id)));
  return pages.flatMap((page) => (page ? [{ id: page.item.id, pattern: patternOf(page.item.title) }] : []));
};
