import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { createDb } from "@ibbun/db";
import { createLlmFromEnv } from "@ibbun/llm";
import { createSudachiNlp } from "@ibbun/nlp";
import { JlptLevel } from "@ibbun/shared";
import { PointPools } from "../../kinds/batch-text/prompt/index.ts";
import { writeLevelPools } from "./level-pools.ts";

const env = z.object({ DATABASE_URL: z.url(), SUDACHI_URL: z.url() }).parse(process.env);
const [level, limit] = z.tuple([JlptLevel, z.coerce.number().int().positive().optional()]).parse([process.argv[2], process.argv[3]]);
const file = new URL(`../../kinds/batch-text/prompt/pools/${level.toLowerCase()}.json`, import.meta.url);
const written = existsSync(file) ? PointPools.parse(JSON.parse(readFileSync(file, "utf8"))) : {};

const db = createDb(env.DATABASE_URL, { max: 6 });
const deps = { a: createAuthoring(db), nlp: createSudachiNlp({ url: env.SUDACHI_URL }), llm: createLlmFromEnv(process.env) };
const result = await writeLevelPools(deps, level, written, limit);
writeFileSync(file, `${JSON.stringify(result.pools, null, 2)}\n`);
for (const line of result.refused) console.log(`refused ${line}`);
console.log(`${Object.keys(result.pools).length} of ${result.studyable} ${level} pools written, $${result.costUsd.toFixed(3)}`);
await db.$client.end();
process.exit(0);
