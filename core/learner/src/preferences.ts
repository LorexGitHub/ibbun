import { z } from "zod";
import { parseOrThrow } from "./parse.ts";

export const Furigana = z.enum(["on", "off", "mixed"]);
export type Furigana = z.infer<typeof Furigana>;

export const Explanations = z.enum(["english", "japanese", "both"]);
export type Explanations = z.infer<typeof Explanations>;

export const BatchTextEvery = z.literal([3, 5]);
export type BatchTextEvery = z.infer<typeof BatchTextEvery>;

export const Preferences = z.strictObject({
  furigana: Furigana,
  convertRomaji: z.boolean(),
  explanations: Explanations,
  batchSize: z.number().int().min(1).max(20),
  batchTextEvery: BatchTextEvery,
});
export type Preferences = z.infer<typeof Preferences>;

export const PreferencesChange = Preferences.partial();
export type PreferencesChange = z.infer<typeof PreferencesChange>;

export const DEFAULT_PREFERENCES: Preferences = {
  furigana: "mixed",
  convertRomaji: true,
  explanations: "english",
  batchSize: 5,
  batchTextEvery: 3,
};

export const changePreferences = (current: Preferences, change: unknown): Preferences => ({
  ...current,
  ...parseOrThrow(PreferencesChange, change),
});
