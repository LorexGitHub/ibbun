import { assertText, type Nlp, type Token } from "./nlp.ts";

const last = (tokens: Token[]): Token => {
  const token = tokens.at(-1);
  if (!token) throw new Error("fake nlp has no previous token");
  return token;
};

export const createFakeNlp = (lexicon: readonly Token[]): Nlp => {
  const longestFirst = [...lexicon].sort((a, b) => b.surface.length - a.surface.length);

  const matchAt = (text: string, start: number): Token => {
    const token = longestFirst.find(({ surface }) => text.startsWith(surface, start));
    if (!token) throw new Error(`fake nlp has no token for "${text.slice(start)}"`);
    return token;
  };

  return {
    async tokenize(text) {
      assertText(text);
      const tokens: Token[] = [];
      for (let start = 0; start < text.length; start += last(tokens).surface.length) tokens.push(matchAt(text, start));
      return tokens;
    },
  };
};
