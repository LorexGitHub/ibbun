import type { Attribution, Example as CoreExample, StudyItemLink, StudyItemPage, StudyItemSummary } from "@ibbun/content-graph";
import type { Credit, Example, ItemPage, Mastery, Related, Summary } from "../contract.ts";

/** Only credits whose licence asks for one beside the content; the rest go on the Credits page. */
export const creditsOf = (attribution: Attribution): Credit[] =>
  attribution
    .filter((c) => c.inline)
    .map((c) => ({ text: [c.author, c.dataset ?? c.licenceName].filter(Boolean).join(" · "), ...(c.url ? { href: c.url } : {}) }));

/** Null for anything but a Grammar Point: Words and Kanji are dictionary data, not browsed. */
export const summaryOf = (s: StudyItemSummary): Summary | null =>
  s.type === "grammar_point" ? { id: s.id, type: s.type, level: s.level, label: s.label, reading: s.reading, meaning: s.meaning } : null;

const exampleOf = (e: CoreExample): Example => ({ id: e.id, text: e.sentence.text, translation: e.sentence.translationEn, credits: creditsOf(e.attribution) });

const relatedOf = (links: StudyItemLink[]): Related[] =>
  links.flatMap((l) => (l.kind === "relates_to" ? [{ summary: summaryOf(l.grammarPoint), note: l.comparison }] : [])).flatMap(({ summary, note }) => (summary ? [{ summary, note }] : []));

/** What the Learner's page shows, or null when the id is not a Grammar Point. */
export const itemPageOf = ({ item, examples, links, attribution }: StudyItemPage, learner: { locked: boolean; introduced: boolean; mastery: Mastery }): ItemPage | null =>
  item.type === "grammar_point"
    ? {
        id: item.id,
        level: item.level,
        ...learner,
        detail: { title: item.title, forms: item.forms, formation: item.formation, register: item.register, meaning: item.meaning, japaneseExplanation: item.japaneseExplanation, notes: item.notes },
        examples: examples.map(exampleOf),
        related: relatedOf(links),
        credits: creditsOf(attribution),
      }
    : null;
