export type Token = {
  readonly surface: string;
  readonly lemma: string;
  // why: katakana reading, not pronunciation: 昨日 → キノウ
  readonly reading: string;
  // why: coarsest level first, unused levels left out
  readonly partOfSpeech: readonly string[];
  readonly conjugation: Conjugation | null;
};

export type Conjugation = { readonly type: string; readonly form: string };

export interface Nlp {
  tokenize(text: string): Promise<Token[]>;
}

export const MAX_TEXT_LENGTH = 10_000;

export class NlpError extends Error {
  override readonly name = "NlpError";
}

export const assertText = (text: string): void => {
  if (text.length > MAX_TEXT_LENGTH) throw new NlpError(`text is ${text.length} characters, the limit is ${MAX_TEXT_LENGTH}`);
};
