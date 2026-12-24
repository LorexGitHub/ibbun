export const patternOf = (title: string): string =>
  title
    .replace(/[(（].*[)）]/u, "")
    .replace(/\s/gu, "")
    .replace(/^[〜～]|[〜～]$/gu, "") || title;

const heightFor = (length: number): number => {
  if (length <= 5) return length;
  return Math.max(4, Math.ceil(length / (length <= 10 ? 2 : 3)));
};

export const columnsOf = (pattern: string): string[] => {
  const glyphs = [...pattern];
  const height = heightFor(glyphs.length);
  return Array.from({ length: Math.ceil(glyphs.length / height) }, (_, i) => glyphs.slice(i * height, (i + 1) * height).join(""));
};
