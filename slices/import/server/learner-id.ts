import { randomUUID } from "node:crypto";
import { LearnerId } from "@ibbun/shared";

export const newLearnerId = (): LearnerId => {
  const id = LearnerId.safeParse(randomUUID());
  if (!id.success) throw new Error("a random UUID is not a LearnerId");
  return id.data;
};
