const NOTE = /[(（][^)）]*[)）]/gu;
const PLACEHOLDER = /[いな]-Adjective( stem)?|文[AB]|V(erb )?ます-stem|V(erb|-)? ?る|[A-Za-z]+-?/gu;
const GAP = /[〜～。、？…]+/gu;

export const GAP_MARK = "〜";

export const patternOf = (title: string): string =>
  title
    .replace(NOTE, "")
    .split(/[/／・]/u)[0]!
    .replace(PLACEHOLDER, GAP_MARK)
    .replace(/[\s+＋]/gu, "")
    .replace(GAP, GAP_MARK)
    .replace(/^〜|〜$/gu, "") || title;

const QUOTED = /(?<![^\s(/])['‘"“](.+?)(?:,|(?<!\.)\.)?['’"”](?![^\s,;:.)/])/gu;
const LEAD = /^(?:(?:used (?:to|for|when|as)|express(?:es|ing)?|indicat(?:es?|ing)|describ(?:es?|ing)|asking|means) )+(?:the idea (?:of|that) |that )?/iu;

export const glossOf = (meaning: string): string => {
  const quoted = new Set([...meaning.matchAll(QUOTED)].map((match) => match[1]!));
  return [...quoted].join(", ") || meaning.replace(LEAD, "").replace(/(?<!\.)\.$/u, "") || meaning;
};
