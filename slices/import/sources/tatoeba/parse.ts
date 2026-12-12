import type { SentenceLink } from "@ibbun/content-graph/authoring";

const NULL = "\\N";

export const rows = (text: string): string[][] =>
  text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.replace(/\r$/, "").split("\t"));

export type Posted = { text: string; author: string | null };

export const parseDetailed = (tsv: string): Map<string, Posted> =>
  new Map(rows(tsv).map(([id, , text, author]) => [id!, { text: text!, author: author && author !== NULL ? author : null }]));

export const parseLinks = (tsv: string): [string, string][] => rows(tsv).map(([jpn, eng]) => [jpn!, eng!]);

export const parseIds = (tsv: string): Set<string> => new Set(rows(tsv).map(([id]) => id!));

export const parseNativeSpeakers = (tsv: string): Set<string> =>
  new Set(rows(tsv).filter(([, level, user]) => level === "5" && user && user !== NULL).map(([, , user]) => user!));

export const chooseTranslation = (translations: string[], owner: (id: string) => string | null, natives: Set<string>): string => {
  const lowest = (ids: string[]) => String(Math.min(...ids.map(Number)));
  const native = translations.filter((id) => {
    const by = owner(id);
    return by !== null && natives.has(by);
  });
  return lowest(native.length ? native : translations);
};

const ITEM = /^([^([{~]+)((?:\([^)]*\))*)(?:\[(\d+)\])?(?:\{([^}]*)\})?~?$/;

type Item = { headword: string; reading: string | null; entry: string | null; sense: number | null; surface: string };

const item = (raw: string): Item | null => {
  const m = ITEM.exec(raw);
  if (!m) return null;
  const parens = [...m[2]!.matchAll(/\(([^)]*)\)/g)].map((p) => p[1]!);
  const entry = parens.find((p) => p.startsWith("#"));
  const reading = parens.find((p) => !p.startsWith("#"));
  return {
    headword: m[1]!,
    reading: reading || null,
    entry: entry ? entry.slice(1) : null,
    sense: m[3] ? Number(m[3]) : null,
    surface: m[4] || m[1]!,
  };
};

export const parseIndexLine = (line: string, text: string): SentenceLink[] => {
  let cursor = 0;
  const links: SentenceLink[] = [];
  for (const raw of line.split(" ")) {
    const parsed = raw ? item(raw) : null;
    if (!parsed) continue;
    const start = text.indexOf(parsed.surface, cursor);
    if (start < 0) continue;
    cursor = start + parsed.surface.length;
    links.push({ entry: parsed.entry, form: parsed.headword, reading: parsed.reading, sense: parsed.sense, start, end: cursor });
  }
  return links;
};

export const parseIndices = (csv: string): Map<string, { english: string; line: string }[]> => {
  const byJapanese = new Map<string, { english: string; line: string }[]>();
  for (const [english, japanese, line] of rows(csv).filter((r) => r.length >= 3)) {
    byJapanese.set(japanese!, [...(byJapanese.get(japanese!) || []), { english: english!, line: line! }]);
  }
  return byJapanese;
};
