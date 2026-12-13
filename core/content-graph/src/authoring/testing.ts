import type { Graph } from "../graph.ts";
import { authoring, type Authoring, type Clock } from "./authoring.ts";
import { memoryStore } from "./store.ts";

export const createFakeAuthoring = (graph: Graph, clock?: Clock): Authoring => authoring(memoryStore(graph), clock);
