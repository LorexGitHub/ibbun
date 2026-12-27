import type { DbOrTx } from "@ibbun/db";
import { authoring, type Authoring, type Clock } from "./authoring.ts";
import { postgresStore, type Transact } from "./store.ts";

export { DERIVED_LINK_TABLES, MAX_ATTEMPTS, StaleVersionError } from "./authoring.ts";
export type { ApprovalDecision, Authoring, Clock, Decision, DerivedLinkTable, GenerationRequest, GenerationRun, NewGenerationRun, NewQueueEntry, QueueEntry, QueueFilter, RecordTable, RequestRuns } from "./authoring.ts";
export type { Row, TableName, Transact, Where } from "./store.ts";
export * from "./schema.ts";
export * from "./snapshot/types.ts";

export const createAuthoring = (db: DbOrTx, clock?: Clock, transact?: Transact): Authoring => authoring(postgresStore(db, transact), clock);
export * from "./checks/index.ts";
export { MatcherRule as matcherRuleSchema } from "../input.ts";
export * from "../fixture/index.ts";
