/** The one Review a visitor can answer before signing up: a Grammar Point in a sentence with a gap, asked for the word that fills it. */
export type Sample = { sentence: string; prompt: string; point: string; explanation: string; accepted: string[] };

export const SAMPLE: Sample = {
  sentence: "水＿飲みます。",
  prompt: "Which particle fills the gap?",
  point: "〜を",
  explanation: "marks what the verb acts on. 水を飲みます means “I drink water”.",
  accepted: ["を", "wo", "o"],
};

export const passes = (sample: Sample, answer: string): boolean => sample.accepted.includes(answer.trim().toLowerCase());
