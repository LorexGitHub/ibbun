import type { JlptLevel } from "@ibbun/shared";

export const SAMPLE_STORIES = {
  level: "N5",
  passageIds: ["00000641-0000-7000-8000-000000000001", "00000641-0000-7000-8000-000000000002"],
} as const satisfies { level: JlptLevel; passageIds: readonly string[] };
