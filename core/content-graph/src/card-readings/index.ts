import readings from "./readings.json" with { type: "json" };

export type Annotation = { text: string; reading?: string };

const JAPANESE = /([\p{Script=Han}々〆ヶ\p{Script=Hiragana}\p{Script=Katakana}ー]+)/u;
const MARKED = /([\p{Script=Hiragana}\p{Script=Katakana}ー]+)|([\p{Script=Han}々〆ヶ]+)\[([^\]]+)\]/gu;

const annotationsOf = (marked: string): Annotation[] =>
  [...marked.matchAll(MARKED)].map(([, plain, text, reading]) => (plain ? { text: plain } : { text: text!, reading: reading! }));

const byPhrase = new Map(readings.map((marked) => [marked.replace(/\[[^\]]+\]/gu, ""), annotationsOf(marked)]));

export const withReadings = (text: string): Annotation[] =>
  text
    .split(JAPANESE)
    .filter((part) => part !== "")
    .flatMap((part) => {
      const known = byPhrase.get(part);
      return known ? known : [{ text: part }];
    });
