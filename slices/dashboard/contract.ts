import { z } from "zod";
import { JlptLevel } from "@ibbun/shared";

const Count = z.number().int().nonnegative().max(1_000_000);

export const Mastery = z.strictObject({
  total: Count,
  known: Count,
});
export type Mastery = z.infer<typeof Mastery>;

export const LevelMastery = z.strictObject({ ...Mastery.shape, level: JlptLevel });
export type LevelMastery = z.infer<typeof LevelMastery>;

export const UnreadText = z.strictObject({
  id: z.string().min(1).max(100),
  episode: z.number().int().positive().max(1_000_000),
  title: z.string().max(200),
  opening: z.string().max(1000),
});
export type UnreadText = z.infer<typeof UnreadText>;

export const Unread = z.strictObject({
  next: UnreadText.nullable(),
  more: Count,
});
export type Unread = z.infer<typeof Unread>;

export const Today = z.strictObject({
  due: Count,
  nextDue: z.iso.datetime().nullable(),
  unread: Unread,
  streakDays: Count,
  levels: z.array(LevelMastery).max(5),
  batchSize: z.number().int().nonnegative().max(1000),
});
export type Today = z.infer<typeof Today>;

export const LevelStep = z.strictObject({ ...LevelMastery.shape, textsRead: Count, started: z.boolean() });
export type LevelStep = z.infer<typeof LevelStep>;

export const WayUp = z.strictObject({ levels: z.array(LevelStep).length(5) });
export type WayUp = z.infer<typeof WayUp>;
