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
