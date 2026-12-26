import { jsonb, pgSchema, text, uuid } from "drizzle-orm/pg-core";

const learningPath = pgSchema("learning_path");

export const learnerPath = learningPath.table("learner_path", {
  learnerId: uuid("learner_id").primaryKey(),
  seed: text("seed").notNull(),
  activeLevels: jsonb("active_levels").$type<string[]>().notNull(),
});
