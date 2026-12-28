import type { Attribution, Example as CoreExample, StudyItemLink, StudyItemPage, StudyItemSummary } from "@ibbun/content-graph";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { Credit, Example, ItemPage, Mastery, Related, Summary } from "../contract.ts";

export const creditsOf = (attribution: Attribution): Credit[] =>
  attribution
    .filter((c) => c.inline)
    .map((c) => ({ text: [c.author, c.dataset ?? c.licenceName].filter(Boolean).join(" · "), ...(c.url ? { href: c.url } : {}) }));

export const summaryOf = (s: StudyItemSummary): Summary | null =>
  s.type === "grammar_point" ? { id: s.id, type: s.type, level: s.level, label: s.label, reading: s.reading, meaning: s.meaning } : null;

const exampleOf = (e: CoreExample): Example => ({ id: e.id, text: e.sentence.text, translation: e.sentence.translationEn, credits: creditsOf(e.attribution) });

const relatedOf = (links: StudyItemLink[]): Related[] =>
  links.flatMap((l) => (l.kind === "relates_to" ? [{ summary: summaryOf(l.grammarPoint), note: l.comparison }] : [])).flatMap(({ summary, note }) => (summary ? [{ summary, note }] : []));

export const itemPageOf = ({ item, examples, links, attribution }: StudyItemPage, learner: { locked: boolean; introduced: boolean; mastery: Mastery }): ItemPage | null =>
  item.type === "grammar_point"
    ? {
        id: item.id,
        level: item.level,
        ...learner,
        detail: { title: item.title, pattern: patternOf(item.title), forms: item.forms, formation: item.formation, register: item.register, meaning: item.meaning, japaneseExplanation: item.japaneseExplanation, notes: item.notes },
        examples: examples.map(exampleOf),
        related: relatedOf(links),
        credits: creditsOf(attribution),
      }
    : null;
