export type FuriganaSegment = { text: string; reading?: string };

const KANJI = /([\p{Script=Han}々〆ヶ]+)/u;

const hiragana = (text: string) => text.replace(/[ァ-ヴ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const escaped = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&");

export const overKanji = ({ text, reading }: FuriganaSegment): FuriganaSegment[] => {
  const parts = text.split(KANJI);
  if (!reading || parts.length === 1) return [{ text }];
  const shape = parts.map((part, i) => (i % 2 ? "(.+?)" : escaped(hiragana(part)))).join("");
  const readings = new RegExp(`^${shape}$`, "u").exec(hiragana(reading));
  if (!readings) return [{ text, reading }];
  return parts.flatMap((part, i) => (part === "" ? [] : [i % 2 ? { text: part, reading: readings[(i + 1) / 2]! } : { text: part }]));
};
