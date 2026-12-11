import { z } from "zod";
import { JlptLevel } from "@ibbun/shared";

/** How many Study Items there are of some kind, and how many of them the Learner knows. */
export const Mastery = z.object({
  total: z.number().int().nonnegative(),
  known: z.number().int().nonnegative(),
});
export type Mastery = z.infer<typeof Mastery>;

/** One JLPT Level's row in "Your way up": every Grammar Point at that level, and how many the Learner knows. */
export const LevelMastery = Mastery.extend({ level: JlptLevel });
export type LevelMastery = z.infer<typeof LevelMastery>;

/** The Batch Text that waits first: "Episode 4 waits: Morning tea →". */
export const UnreadText = z.object({
  id: z.string().min(1),
  episode: z.number().int().positive(),
  title: z.string(),
});
export type UnreadText = z.infer<typeof UnreadText>;

/** Batch Texts the Learner has not finished. They wait on Today and never count toward the number. */
export const Unread = z.object({
  /** The oldest one, or null when none waits. */
  next: UnreadText.nullable(),
  /** How many wait after `next`. */
  more: z.number().int().nonnegative(),
});
export type Unread = z.infer<typeof Unread>;

/** `GET /api/dashboard/today`. */
export const Today = z.object({
  /** Grammar Point Reviews due now: the one number on Today. */
  due: z.number().int().nonnegative(),
  /** When the next Review comes due (ISO time), while none is due now; null when nothing is scheduled. */
  nextDue: z.iso.datetime().nullable(),
  unread: Unread,
  /** Days in a row, up to today or yesterday, with at least one Review. */
  streakDays: z.number().int().nonnegative(),
  /** N5 first, one entry per level. */
  levels: z.array(LevelMastery),
  /** How many new Grammar Points one Learn batch holds, for "Learn 5 new". */
  batchSize: z.number().int().positive(),
});
export type Today = z.infer<typeof Today>;

/** `GET /api/dashboard/levels/:level`: one JLPT Level's page. */
export const LevelPage = z.object({
  level: JlptLevel,
  /** The level's one Grammar track. */
  grammarPoint: Mastery,
  /** Grammar Point Reviews of this level that are due now. */
  due: z.number().int().nonnegative(),
  /** Batch Texts the Learner has finished reading at this level. */
  textsRead: z.number().int().nonnegative(),
});
export type LevelPage = z.infer<typeof LevelPage>;
