import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { announceDatabaseTarget, createDb, resolveDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { createLlmFromEnv } from "@ibbun/llm";
import { createSudachiNlp } from "@ibbun/nlp";
import { JlptLevel } from "@ibbun/shared";
import { PointPools } from "../../kinds/batch-text/prompt/index.ts";
import { parseStrict } from "../../parse.ts";
import { writeLevelPools } from "./level-pools.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
const Args = z.union([z.tuple([JlptLevel]), z.tuple([JlptLevel, z.string().regex(/^[1-9]\d{0,3}$/).transform(Number)])]);
const [level, limit] = parseStrict(Args, rest, "arguments: [--online] <level> [limit]");
const target = resolveDatabaseTarget(process.env, { online });
const Env = z.strictObject({ SUDACHI_URL: z.url() });
const env = parseStrict(Env, { SUDACHI_URL: process.env.SUDACHI_URL }, "environment");
const file = new URL(`../../kinds/batch-text/prompt/pools/${level.toLowerCase()}.json`, import.meta.url);
const written = existsSync(file) ? parseStrict(PointPools, JSON.parse(readFileSync(file, "utf8")), "written pools") : {};

announceDatabaseTarget(target, "pools");
const db = createDb(target.url, { max: 6, iamRegion: target.iamRegion });
const deps = { a: createAuthoring(db), nlp: createSudachiNlp({ url: env.SUDACHI_URL }), llm: createLlmFromEnv(process.env) };
const result = await writeLevelPools(deps, level, written, limit);
writeFileSync(file, `${JSON.stringify(result.pools, null, 2)}\n`);
for (const line of result.refused) console.log(`refused ${line}`);
console.log(`${Object.keys(result.pools).length} of ${result.studyable} ${level} pools written, $${result.costUsd.toFixed(3)}`);
await db.$client.end();
process.exit(0);
